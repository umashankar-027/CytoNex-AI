"""Local-only educational blood-cell classifier. Never use for patient diagnosis."""
import os
os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")
os.environ.setdefault("OMP_NUM_THREADS", "2")
os.environ.setdefault("TF_NUM_INTRAOP_THREADS", "2")
os.environ.setdefault("TF_NUM_INTEROP_THREADS", "2")
from pathlib import Path
from io import BytesIO
import base64, json, threading
from flask import Flask, request, jsonify, send_from_directory
from PIL import Image, ImageOps, UnidentifiedImageError
import numpy as np
import tensorflow as tf
from waitress import serve

BASE = Path(__file__).resolve().parent
ART = BASE / "artifacts"
UI = BASE / "dashboard"
app = Flask(__name__, static_folder=None)
app.config.update(MAX_CONTENT_LENGTH=9*1024*1024)
Image.MAX_IMAGE_PIXELS = 12_000_000
model = None
labels = json.loads((ART/"labels.json").read_text(encoding="utf-8"))
classes = labels["classes"]
size = int(labels["image_size"])
metrics = json.loads((ART/"metrics.json").read_text(encoding="utf-8"))
model_lock = threading.Lock()

def load_model():
    global model
    if model is None:
        model = tf.keras.models.load_model(ART/"all_classifier.keras", compile=False)
    return model

def encode_image(image):
    buf=BytesIO()
    image.save(buf, "PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")

def infer(image):
    # Match the exact resize used by the training notebook (0..255).
    batch=tf.expand_dims(tf.image.resize(np.asarray(image), [size,size], antialias=True),0)
    with model_lock:
        net=load_model()
        scores=net(batch,training=False).numpy()[0]
        if len(scores)!=4 or not np.isfinite(scores).all():
            raise ValueError("Invalid model output")
        top=int(np.argmax(scores))
        # The selected transfer model is a frozen CNN plus a separate LSTM head.
        # Grad-CAM maps gradient-weighted final CNN activations; not a lesion map.
        backbone=net.get_layer("mobilenetv2_0.50_96")
        preprocess=net.get_layer("rescaling_1")
        head=net.get_layer("lstm_head")
        activations=backbone(preprocess(batch),training=False)
        with tf.GradientTape() as tape:
            tape.watch(activations)
            prediction=head(activations,training=False)[:,top]
        gradients=tape.gradient(prediction,activations)
        if gradients is None:
            raise RuntimeError("Feature-gradient calculation unavailable")
        weights=tf.reduce_mean(gradients,axis=(1,2),keepdims=True)
        heat=tf.nn.relu(tf.reduce_sum(activations*weights,axis=-1))[0]
        heat=tf.math.divide_no_nan(heat,tf.reduce_max(heat))
        heat=tf.image.resize(heat[None,...,None],[size,size],method="bilinear")[0,:,:,0].numpy()
    preview=ImageOps.contain(image,(360,360))
    resized_image=ImageOps.fit(image,(size,size))
    h=heat
    col=np.stack([np.clip(2*h,0,1), np.clip(2*h-0.5,0,1), np.clip(1-2*h,0,1)],axis=-1)
    rgb=np.asarray(resized_image,dtype=np.float32)
    alpha=(0.55*h)[...,None]
    overlay=Image.fromarray(np.clip(rgb*(1-alpha)+255*col*alpha,0,255).astype(np.uint8),"RGB").resize((360,360),Image.Resampling.BILINEAR)
    return {"scores":[float(x) for x in scores],"class_index":top,"top_class":classes[top],
            "preview":encode_image(preview),"heatmap":encode_image(overlay),
            "heatmap_available":bool(float(np.max(heat))>0),"model":"MobileNetV2 + LSTM",
            "notice":"Unvalidated educational result; not a diagnosis or calibrated probability."}

@app.after_request
def headers(resp):
    resp.headers["Cache-Control"]="no-store"
    resp.headers["X-Content-Type-Options"]="nosniff"
    resp.headers["Referrer-Policy"]="no-referrer"
    return resp

@app.get("/")
def home():
    return send_from_directory(UI,"index.html")
@app.get("/styles.css")
def styles():
    return send_from_directory(UI,"styles.css")
@app.get("/app.js")
def script():
    return send_from_directory(UI,"app.js")
@app.get("/results/<name>")
def results(name):
    if name not in {"confusion_matrix.png","training_curves.png"}:
        return jsonify(error="Not found"),404
    return send_from_directory(ART,name)
DEMO_SAMPLES = {
    "benign.jpg": "Benign",
    "early-pre-b.jpg": "Malignant early Pre-B",
    "pre-b.jpg": "Malignant Pre-B",
    "pro-b.jpg": "Malignant Pro-B",
}

@app.get("/api/samples")
def sample_list():
    return jsonify(samples=[{"filename": name, "label": label, "url": "/samples/" + name}
                            for name, label in DEMO_SAMPLES.items() if (BASE/"samples"/name).is_file()])

@app.get("/samples/<name>")
def demo_sample(name):
    if name not in DEMO_SAMPLES or not (BASE/"samples"/name).is_file():
        return jsonify(error="Sample unavailable"),404
    return send_from_directory(BASE/"samples", name)
@app.get("/api/info")
def info():
    return jsonify(classes=classes,metrics=metrics,validation_accuracy=.9668,
                   baseline_validation_accuracy=.2365,model="MobileNetV2 + LSTM",
                   image_size=size, status="Ready", split="Image-level, not patient-independent")
@app.post("/api/predict")
def predict():
    if request.form.get("educational")!="yes":
        return jsonify(error="Confirm this is an educational, de-identified example."),400
    upload=request.files.get("image")
    if not upload:
        return jsonify(error="Choose a microscopy image."),400
    try:
        upload.stream.seek(0, 2)
        if upload.stream.tell()>8*1024*1024:
            return jsonify(error="Image exceeds the 8 MB upload limit."),413
        upload.stream.seek(0)
        with Image.open(upload.stream) as img:
            if img.format not in {"PNG","JPEG","BMP","WEBP"}:
                return jsonify(error="Use PNG, JPG, BMP or WEBP."),400
            if img.width*img.height>12_000_000:
                return jsonify(error="Image exceeds 12 megapixels."),400
            image=ImageOps.exif_transpose(img).convert("RGB")
        return jsonify(infer(image))
    except (UnidentifiedImageError, Image.DecompressionBombError, ValueError, OSError):
        return jsonify(error="Invalid or unreadable image. Choose a valid educational sample."),400
    except Exception:
        app.logger.exception("Inference failed")
        return jsonify(error="Local model inference failed. Check the server log."),500
@app.errorhandler(413)
def too_large(_):
    return jsonify(error="Image exceeds the 8 MB upload limit."),413

if __name__=="__main__":
    load_model()
    print("Research dashboard ready: http://127.0.0.1:5055",flush=True)
    serve(app, host="127.0.0.1", port=5055, threads=2)
