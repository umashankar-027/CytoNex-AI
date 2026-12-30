"""Educational microscopy classifier, local inference only."""
from pathlib import Path
import json
import tkinter as tk
from tkinter import filedialog, messagebox
from PIL import Image, ImageTk
import numpy as np
import tensorflow as tf

BASE = Path(__file__).resolve().parent / "artifacts"
root = tk.Tk()
root.title("Blood Cell Classification | CNN-LSTM")
root.geometry("560x650")
root.configure(bg="#0b1830")
tk.Label(root, text="Blood Cell Classifier", font=("Segoe UI", 22, "bold"), bg="#0b1830", fg="#d7efff").pack(pady=(25,8))
tk.Label(root, text="Academic research demo · Not for diagnosis", bg="#0b1830", fg="#a8bcd7").pack()
preview = tk.Label(root, text="Select a microscopy image", bg="#133252", fg="white", width=40, height=15)
preview.pack(pady=20)
result = tk.StringVar(value="Load trained model to begin.")
tk.Label(root, textvariable=result, wraplength=490, font=("Segoe UI", 14), bg="#0b1830", fg="#d7efff").pack(pady=16)
model = None
def choose():
    global model
    path = filedialog.askopenfilename(filetypes=[("Images","*.jpg *.jpeg *.png *.bmp")])
    if not path: return
    try:
        meta = json.loads((BASE/"labels.json").read_text())
        if model is None:
            model = tf.keras.models.load_model(BASE/"all_classifier.keras", compile=False)
        im = Image.open(path).convert("RGB")
        size = int(meta["image_size"])
        data = tf.image.resize(np.asarray(im), [size,size], antialias=True)
        scores = model(np.expand_dims(data.numpy(),0), training=False).numpy()[0]
        idx = int(np.argmax(scores))
        im.thumbnail((350,300))
        photo = ImageTk.PhotoImage(im)
        preview.configure(image=photo, text="", width=350, height=300)
        preview.image = photo
        result.set(f"Model class: {meta['classes'][idx]}\nModel score: {scores[idx]:.1%}\nNot a diagnostic probability.")
    except Exception as exc:
        messagebox.showerror("Unable to classify", str(exc))
tk.Button(root, text="Choose image", font=("Segoe UI", 13), command=choose, bg="#63cff8", fg="#0b1830").pack(pady=12)
root.mainloop()
