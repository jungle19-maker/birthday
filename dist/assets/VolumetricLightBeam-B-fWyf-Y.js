import{r as a,a_ as f,D as p,C as g,aF as y,b0 as r}from"./three-core-FHS9jcis.js";const h=`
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
`,x=`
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
`,V=({position:i=[0,2.2,0],rotation:s=[0,0,0],topRadius:v=.22,bottomRadius:l=1.45,height:n=4.2,color:t="#fde68a",opacity:o=.085,reducedMotion:m=!1,isLowPower:c=!1})=>{const e=a.useRef(null),u=a.useMemo(()=>({uniforms:{uColor:{value:new g(t)},uOpacity:{value:o}},vertexShader:h,fragmentShader:x,transparent:!0,depthWrite:!1,side:p,blending:f}),[t,o]);return a.useEffect(()=>()=>{e.current?.dispose()},[]),y(d=>{m||!e.current||(e.current.uniforms.uOpacity.value=o*(.88+Math.sin(d.clock.elapsedTime*1.35)*.12))}),c?null:r.jsxs("mesh",{position:i,rotation:s,children:[r.jsx("cylinderGeometry",{args:[v,l,n,24,1,!0]}),r.jsx("shaderMaterial",{ref:e,args:[u]})]})};export{V};
