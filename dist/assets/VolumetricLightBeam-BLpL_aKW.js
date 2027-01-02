import{b0 as e,r as d,a_ as u,D as g,C as h,aF as x}from"./three-core-FHS9jcis.js";const m=["linear-gradient(180deg, #fff5f8 0%, #ff85b3 24%, #ff3d8b 62%, #d81b60 100%)","linear-gradient(180deg, #fffbeb 0%, #fde047 26%, #fb923c 66%, #ea580c 100%)","linear-gradient(180deg, #fefce8 0%, #fef08a 26%, #facc15 64%, #ca8a04 100%)","linear-gradient(180deg, #ecfdf5 0%, #6ee7b7 24%, #2dd4bf 62%, #0d9488 100%)","linear-gradient(180deg, #f0f9ff 0%, #7dd3fc 24%, #38bdf8 62%, #0284c7 100%)","linear-gradient(180deg, #faf5ff 0%, #d8b4fe 24%, #c084fc 62%, #9333ea 100%)"],w=({text:t,className:l=""})=>{const f=t.split(" ");let o=0;return e.jsxs("span",{"aria-label":t,className:`inline-flex flex-wrap items-center justify-center gap-x-[0.26em] gap-y-[0.06em] font-fredoka font-bold tracking-[0.02em] ${l}`,children:[e.jsx("span",{className:"sr-only",children:t}),f.map((s,a)=>{if(s==="❤️")return e.jsx("span",{"aria-hidden":"true",className:"relative inline-flex items-center justify-center px-[0.04em] select-none",style:{filter:"drop-shadow(0 4px 6px rgba(10, 3, 24, 0.72)) drop-shadow(0 1px 0 rgba(255, 255, 255, 0.3))"},children:"❤️"},`heart-${a}`);const n=Array.from(s);return e.jsx("span",{"aria-hidden":"true",className:"inline-flex whitespace-nowrap",children:n.map((i,c)=>{const r=m[o%m.length];return o+=1,e.jsxs("span",{className:"relative inline-block select-none",children:[e.jsx("span",{className:"pixar-depth-layer font-fredoka font-bold",style:{fontWeight:800},children:i}),e.jsx("span",{className:"pixar-gloss-face absolute inset-0 font-fredoka font-bold bg-clip-text text-transparent",style:{fontWeight:800,backgroundImage:r},children:i})]},`${a}-${c}`)})},`${s}-${a}`)})]})},b=`
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`,y=`
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  void main() {
    // Smooth vertical fade: completely dissolves before hitting floor (vUv.y = 0) & blends near apex (vUv.y = 1)
    float bottomFade = smoothstep(0.02, 0.42, vUv.y);
    float topFade = smoothstep(1.0, 0.72, vUv.y);
    float vertical = bottomFade * topFade * (0.45 + 0.55 * vUv.y);

    // Smooth view-space fresnel rim fade so cone silhouette edges are completely seamless
    float ndotv = abs(dot(normalize(vNormalView), normalize(vViewPos)));
    float rimFade = pow(ndotv, 2.35);

    float alpha = vertical * rimFade * uOpacity;
    gl_FragColor = vec4(uColor, alpha);
  }
`,E=({position:t=[0,2.2,0],rotation:l=[0,0,0],topRadius:f=.22,bottomRadius:o=1.45,height:s=4.2,color:a="#fde68a",opacity:n=.085,reducedMotion:i=!1,isLowPower:c=!1})=>{const r=d.useRef(null),v=d.useMemo(()=>({uniforms:{uColor:{value:new h(a)},uOpacity:{value:n}},vertexShader:b,fragmentShader:y,transparent:!0,depthWrite:!1,side:g,blending:u}),[a,n]);return d.useEffect(()=>()=>{r.current?.dispose()},[]),x(p=>{i||!r.current||(r.current.uniforms.uOpacity.value=n*(.88+Math.sin(p.clock.elapsedTime*1.35)*.12))}),c?null:e.jsxs("mesh",{position:t,rotation:l,children:[e.jsx("cylinderGeometry",{args:[f,o,s,24,1,!0]}),e.jsx("shaderMaterial",{ref:r,args:[v]})]})};export{w as P,E as V};
