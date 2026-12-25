/* RAY[32]. The readable source is in src/. */
function o(t,n){if(!t)return;let e=document.createElement("a"),c=URL.createObjectURL(t);e.href=c,e.download=n,e.hidden=!0,document.body.append(e),e.click(),e.remove(),setTimeout(()=>URL.revokeObjectURL(c),12e4)}export{o as a};
