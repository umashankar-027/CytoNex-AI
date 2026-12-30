const $=id=>document.getElementById(id);
let file=null,last=null,history=[],singleBusy=false;
let classes=["Benign","Malignant early Pre-B","Malignant Pre-B","Malignant Pro-B"];
function drawBars(scores=[0,0,0,0]){ $("bars").replaceChildren(); classes.forEach((c,i)=>{const row=document.createElement("div"),label=document.createElement("div"),name=document.createElement("span"),value=document.createElement("span"),track=document.createElement("div"),fill=document.createElement("i");label.className="barlabel";name.textContent=c;value.textContent=last?(100*scores[i]).toFixed(1)+"%":"—";label.append(name,value);track.className="track";fill.style.width=Math.max(0,Math.min(100,scores[i]*100))+"%";track.append(fill);row.append(label,track);$("bars").append(row);});}
function tab(name){document.querySelectorAll(".tab").forEach(s=>s.hidden=s.id!==name);document.querySelectorAll(".nav").forEach(b=>b.classList.toggle("active",b.dataset.tab===name));window.scrollTo(0,0);}
document.querySelectorAll(".nav").forEach(b=>b.onclick=()=>tab(b.dataset.tab));
fetch("/api/info").then(r=>r.json()).then(d=>{$("connection").textContent="Model ready";classes=d.classes;$("accuracy").textContent=(d.metrics.test_accuracy*100).toFixed(2)+"%";let report=d.metrics.classification_report;$("f1").textContent=report["macro avg"]["f1-score"].toFixed(3);classes.forEach(c=>{let r=report[c],tr=document.createElement("tr");[c,r.precision.toFixed(3),r.recall.toFixed(3),r["f1-score"].toFixed(3),r.support].forEach(t=>{let td=document.createElement("td");td.textContent=t;tr.append(td)});$("metricrows").append(tr)});drawBars(); renderComparison(d)}).catch(()=>{$("connection").textContent="Model service unavailable"});
function select(f){if(singleBusy||!f)return;if(!["image/png","image/jpeg","image/bmp","image/webp","image/x-ms-bmp"].includes(f.type)||f.size>8*1024*1024){$("status").textContent="Choose a supported image under 8 MB.";return}file=f;last=null;$("save").disabled=true;$("class").textContent="—";$("score").textContent="Ready to analyze";$("resultstate").textContent="Sample selected";$("heat").hidden=true;$("heatplaceholder").hidden=false;const url=URL.createObjectURL(f);$("preview").onload=()=>URL.revokeObjectURL(url);$("preview").src=url;$("preview").hidden=false;$("empty").hidden=true;$("filename").textContent=f.name+" · "+(f.size/1024).toFixed(1)+" KB";$("status").textContent="";drawBars();enable()}
function enable(){$("analyze").disabled=singleBusy||!file||!$("consent").checked;}
$("browse").onclick=()=>$("file").click();$("drop").onclick=e=>{if(e.target!==$("browse")&&e.target!==$("file")&&!$("empty").hidden)$("file").click();else if(e.target===$("preview"))$("file").click()};
$("file").onchange=e=>select(e.target.files[0]);$("consent").onchange=enable;
["dragenter","dragover"].forEach(e=>$("drop").addEventListener(e,x=>{x.preventDefault();$("drop").classList.add("drag")}));
["dragleave","drop"].forEach(e=>$("drop").addEventListener(e,x=>{x.preventDefault();$("drop").classList.remove("drag")}));
$("drop").addEventListener("drop",e=>select(e.dataTransfer.files[0]));
$("analyze").onclick=async()=>{if(!file||!$("consent").checked)return;const selected=file;singleBusy=true;$("analyze").disabled=true;$("status").textContent="Analyzing local sample…";$("resultstate").textContent="Processing";const body=new FormData();body.append("image",selected);body.append("educational","yes");
try{const r=await fetch("/api/predict",{method:"POST",body});const d=await r.json();if(!r.ok)throw Error(d.error||"Analysis failed");if(file!==selected)return;last={...d,filename:selected.name,time:new Date().toLocaleString()};$("class").textContent=d.top_class;$("score").textContent="Top model score: "+(100*d.scores[d.class_index]).toFixed(1)+"% (uncalibrated)";$("resultstate").textContent="Analysis complete";drawBars(d.scores);$("heat").src=d.heatmap;$("heat").hidden=!d.heatmap_available;$("heatplaceholder").hidden=d.heatmap_available;$("heatplaceholder").textContent="No positive Grad-CAM signal for this sample.";$("status").textContent="Analysis complete.";$("save").disabled=false;remember(last)}catch(e){$("status").textContent=e.message;$("resultstate").textContent="Analysis failed"}finally{singleBusy=false;enable()}};
$("save").onclick=()=>{if(last)report(last)};
function renderHistory(){let h=$("history");h.replaceChildren();if(!history.length){let p=document.createElement("p");p.textContent="No analyses yet. Run an image in Analysis Studio.";h.append(p);return}history.forEach(d=>{let row=document.createElement("div"),info=document.createElement("div"),name=document.createElement("strong"),small=document.createElement("small"),button=document.createElement("button");row.className="record";name.textContent=d.filename;small.textContent=d.time+" · "+d.top_class;info.append(name,small);button.className="secondary";button.textContent="PDF report ↓";button.onclick=()=>report(d);row.append(info,button);h.append(row)})}
$("clear").onclick=()=>{history=[];renderHistory()};drawBars();


function remember(d){history.unshift(d);history=history.slice(0,25);renderHistory()}
function pct(n){return Number.isFinite(n)?(n*100).toFixed(2)+"%":"--"}
function renderComparison(d){
 const base=d.baseline_validation_accuracy,transfer=d.validation_accuracy;
 for(const id of ["baseval","basebarlabel","basetable"]) $(id).textContent=pct(base);
 for(const id of ["transval","transbarlabel","transtable"]) $(id).textContent=pct(transfer);
 $("gainval").textContent="+"+((transfer-base)*100).toFixed(2);
 $("basebar").style.width=pct(base);$("transbar").style.width=pct(transfer);
 $("testtable").textContent=pct(d.metrics.test_accuracy)
}
const supported=["image/png","image/jpeg","image/bmp","image/webp","image/x-ms-bmp"];
let demoSamples=[],queue=[],batchBusy=false;
function button(label,handler){let b=document.createElement("button");b.className="secondary smallbutton";b.type="button";b.textContent=label;b.onclick=handler;return b}
function renderQueue(){
 $("batchqueue").replaceChildren();
 if(!queue.length){let p=document.createElement("p");p.textContent="No images selected."; $("batchqueue").append(p)}
 queue.forEach((f,i)=>{let row=document.createElement("div");row.className="queueitem";let name=document.createElement("strong");name.textContent=f.name+" ("+(f.size/1024).toFixed(1)+" KB)";let remove=button("Remove",()=>{if(!batchBusy){queue.splice(i,1);renderQueue()}});remove.disabled=batchBusy;row.append(name,remove);$("batchqueue").append(row)});
 $("batchrun").disabled=batchBusy||!queue.length||!$("batchconsent").checked;
 $("batchclear").disabled=batchBusy;$("batchfile").disabled=batchBusy;$("batchconsent").disabled=batchBusy;$("queueall").disabled=batchBusy||!demoSamples.length;
}
$("batchfile").onchange=e=>{
 if(batchBusy)return;
 let incoming=Array.from(e.target.files),valid=incoming.filter(f=>supported.includes(f.type)&&f.size<=8*1024*1024);
 queue=valid.slice(0,8);$("batchstatus").textContent=[valid.length<incoming.length?"Unsupported or oversized images excluded.":"",valid.length>8?"Only the first eight images were queued.":""].filter(Boolean).join(" ");
 $("batchprogress").hidden=true;$("batchresults").replaceChildren();$("batchsummary").textContent="Ready to run";renderQueue()
};
$("batchconsent").onchange=renderQueue;
$("batchclear").onclick=()=>{if(batchBusy)return;queue=[];$("batchfile").value="";$("batchstatus").textContent="";$("batchprogress").hidden=true;$("batchresults").replaceChildren();$("batchsummary").textContent="Awaiting images";renderQueue()};
async function predictOne(f){
 const body=new FormData();body.append("image",f);body.append("educational","yes");
 const r=await fetch("/api/predict",{method:"POST",body}),d=await r.json();if(!r.ok)throw Error(d.error||"Analysis failed");
 return {...d,filename:f.name,time:new Date().toLocaleString()};
}
function batchRow(f,d,err){
 let tr=document.createElement("tr");
 for(const txt of [f.name,d?d.top_class:err,d?pct(d.scores[d.class_index]):"--"]){let td=document.createElement("td");td.textContent=txt;if(!d&&txt===err)td.className="resultfail";tr.append(td)}
 let td=document.createElement("td");if(d)td.append(button("PDF",()=>report(d)));else td.textContent="--";
 tr.append(td);$("batchresults").append(tr)
}
$("batchrun").onclick=async()=>{
 if(batchBusy||!queue.length||!$("batchconsent").checked)return;
 batchBusy=true;const batch=queue.slice();let ok=0;
 $("batchresults").replaceChildren();$("batchprogress").hidden=false;$("batchprogress").max=batch.length;$("batchprogress").value=0;renderQueue();
 for(let i=0;i<batch.length;i++){
  $("batchstatus").textContent="Processing "+(i+1)+" of "+batch.length+"...";
  try{let d=await predictOne(batch[i]);remember(d);batchRow(batch[i],d);ok++}
  catch(e){batchRow(batch[i],null,e.message)}
  $("batchprogress").value=i+1;$("batchsummary").textContent=ok+" / "+(i+1)+" completed";
 }
 $("batchstatus").textContent="Batch complete: "+ok+" succeeded, "+(batch.length-ok)+" failed.";batchBusy=false;renderQueue()
};


async function sampleFile(s){const r=await fetch(s.url);if(!r.ok)throw Error("Local sample unavailable.");const b=await r.blob();return new File([b],s.filename,{type:"image/jpeg"})}
function showSamples(){
 const grid=$("samplegrid");grid.replaceChildren();
 if(!demoSamples.length){let p=document.createElement("p");p.textContent="Sample files not installed. Run the optional sample export cell in Colab, then extract the four files into samples/.";grid.append(p);return}
 for(const s of demoSamples){
  let card=document.createElement("article");card.className="panel samplecard";let img=document.createElement("img");img.src=s.url;img.alt="Dataset example: "+s.label;img.loading="lazy";
  let body=document.createElement("div");body.className="samplebody";let title=document.createElement("h3");title.textContent=s.label;
  let tag=document.createElement("span");tag.className="tag";tag.textContent="Held-out dataset label";
  let p=document.createElement("p");p.textContent=s.filename;
  let b=button("Use this sample",async()=>{if(singleBusy)return;try{let f=await sampleFile(s);if(singleBusy)return;tab("workspace");$("consent").checked=false;select(f);document.querySelector(".workspace").scrollIntoView({block:"start",behavior:"smooth"})}catch(e){b.textContent=e.message}});
  body.append(title,tag,p,b);card.append(img,body);grid.append(card)
 }
}
fetch("/api/samples").then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>{demoSamples=d.samples;showSamples();renderQueue()}).catch(()=>{demoSamples=[];showSamples();renderQueue()});
$("queueall").onclick=async()=>{if(batchBusy||!demoSamples.length)return;try{queue=await Promise.all(demoSamples.map(sampleFile));$("batchresults").replaceChildren();$("batchprogress").hidden=true;$("batchconsent").checked=false;$("batchsummary").textContent="Ready to run";$("batchstatus").textContent="All local demo samples queued.";tab("batch");renderQueue()}catch(e){$("queueall").textContent="Samples unavailable"}};
renderQueue();

const enc=new TextEncoder();
const ascii=s=>String(s).normalize("NFKD").replace(/[^\x20-\x7e]/g,"?").replace(/[\\()]/g,"\\$&");
async function jpeg(data){
 if(!data||!data.startsWith("data:image/png;base64,"))return null;
 const img=new Image();img.src=data;await img.decode();
 const c=document.createElement("canvas");c.width=img.naturalWidth;c.height=img.naturalHeight;
 const ctx=c.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0);
 const blob=await new Promise(resolve=>c.toBlob(resolve,"image/jpeg",.90));
 return {bytes:new Uint8Array(await blob.arrayBuffer()),width:c.width,height:c.height}
}
function pdfBlob(objects){
 let chunks=[],size=0;function add(part){let b=typeof part==="string"?enc.encode(part):part;chunks.push(b);size+=b.length}
 add("%PDF-1.4\n");let offsets=[0];objects.forEach((parts,i)=>{offsets.push(size);add((i+1)+" 0 obj\n");for(const part of parts)add(part);add("\nendobj\n")});
 const xref=size;add("xref\n0 "+offsets.length+"\n0000000000 65535 f \n");
 for(const offset of offsets.slice(1))add(String(offset).padStart(10,"0")+" 00000 n \n");
 add("trailer\n<< /Size "+offsets.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n");
 return new Blob(chunks,{type:"application/pdf"})
}
async function report(d){
 try{
 const original=await jpeg(d.preview),heat=d.heatmap_available?await jpeg(d.heatmap):null,images=[original,heat].filter(Boolean);
 let ops=[];const rect=(x,y,w,h,color)=>ops.push(color+" rg "+x+" "+y+" "+w+" "+h+" re f");
 const text=(str,x,y,sz=11,bold=false,color="0.10 0.18 0.25")=>ops.push("BT /"+(bold?"F2":"F1")+" "+sz+" Tf "+color+" rg 1 0 0 1 "+x+" "+y+" Tm ("+ascii(str)+") Tj ET");
 const putImage=(im,index,x,y,w,h)=>{if(!im)return;let r=Math.min(w/im.width,h/im.height),iw=im.width*r,ih=im.height*r;ops.push("q "+iw.toFixed(2)+" 0 0 "+ih.toFixed(2)+" "+(x+(w-iw)/2).toFixed(2)+" "+(y+(h-ih)/2).toFixed(2)+" cm /Im"+index+" Do Q")};
 rect(0,752,595,90,"0.04 0.11 0.17");rect(35,783,5,31,"0.16 0.75 0.66");
 text("CYTONEX AI",52,799,24,true,"1 1 1");text("ALL RESEARCH STUDIO  /  MODEL ANALYSIS REPORT",52,778,10,false,"0.65 0.9 0.87");
 rect(35,693,525,43,"0.97 0.93 0.83");text("RESEARCH PROTOTYPE - NOT A MEDICAL DIAGNOSIS",47,720,11,true,"0.48 0.28 0.08");text("Not clinically validated. Scores are uncalibrated and must not guide treatment.",47,706,10,false);
 text("Sample: "+String(d.filename).slice(0,67),35,670,11,true);text("Generated: "+String(d.time).slice(0,48),35,654,10);text("Architecture: "+d.model,35,638,10);

 rect(35,566,525,55,"0.88 0.96 0.95");text("MODEL'S TOP CLASS",47,606,9,true,"0.11 0.37 0.36");text(d.top_class+"  |  "+pct(d.scores[d.class_index]),47,580,18,true,"0.08 0.36 0.33");
 text("RELATIVE MODEL SCORES",35,546,11,true);
 classes.forEach((c,i)=>{let y=523-i*28;text(c,35,y,10);rect(228,y-2,260,9,"0.89 0.92 0.94");rect(228,y-2,260*Math.max(0,Math.min(1,d.scores[i])),9,"0.13 0.68 0.62");text(pct(d.scores[i]),497,y,10,true)});
 text("INPUT SAMPLE",35,414,10,true);text("GRAD-CAM FEATURE OVERLAY",304,414,10,true);
 rect(35,224,256,180,"0.94 0.96 0.97");rect(304,224,256,180,"0.94 0.96 0.97");if(original)putImage(original,1,39,228,248,172);
 if(heat)putImage(heat,original?2:1,308,228,248,172);else text("No positive feature signal",316,309,11);
 text("Heatmap illustrates coarse model feature influence, not lesion localization.",35,207,10);
 text("EVALUATION CONTEXT",35,181,11,true);text("Held-out image-level test accuracy: 93.58% (483 dataset images).",35,162,11);
 text("The image-level split is not patient-independent; clinical validity is not established.",35,146,10);
 text("This model always chooses a known class, including for unrelated images.",35,130,10);
 rect(35,110,525,1,"0.8 0.86 0.89");text("Dataset: Mehrad Aria et al., ALL segmented image dataset (Kaggle).",35,91,9);
 text("Private research report  |  Umashankar S  |  Page 1 of 1",35,46,9,false,"0.36 0.44 0.50");
 const stream=enc.encode(ops.join("\n")+"\n");
 const resources=images.map((_,i)=>"/Im"+(i+1)+" "+(7+i)+" 0 R").join(" ");
 const objects=[["<< /Type /Catalog /Pages 2 0 R >>"],["<< /Type /Pages /Kids [3 0 R] /Count 1 >>"],["<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> /XObject << "+resources+" >> >> /Contents 6 0 R >>"],["<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"],["<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"],["<< /Length "+stream.length+" >>\nstream\n",stream,"endstream"]];
 images.forEach(im=>objects.push(["<< /Type /XObject /Subtype /Image /Width "+im.width+" /Height "+im.height+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+im.bytes.length+" >>\nstream\n",im.bytes,"\nendstream"]));
 const blob=pdfBlob(objects),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="CytoNex_Report_"+d.filename.replace(/[^a-z0-9._-]/gi,"_").replace(/\.[^.]+$/,"")+".pdf";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }catch(e){$("status").textContent="PDF export failed: "+e.message;$("batchstatus").textContent="PDF export failed: "+e.message}
}


