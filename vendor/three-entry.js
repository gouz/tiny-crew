// Source of panel/vendor/three.js: three.js plus the few addons the panel uses, in one ES module.
// Rebuild with `npm install && npm run build:three` (see package.json).
export * from 'three'
export { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
export { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
export { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
