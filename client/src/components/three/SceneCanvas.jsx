import { useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { useMediaQuery, useReducedMotionPref } from '../../hooks/index.js';

/** Cheap, side-effect-free WebGL capability probe. */
export function supportsWebGL() {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return false;
    const lose = gl.getExtension('WEBGL_lose_context');
    lose?.loseContext?.();
    return true;
  } catch {
    return false;
  }
}

/**
 * SceneCanvas — the one WebGL host used by DearSpark.
 *
 * Performance contract:
 *  - renders only while the scene is on screen and the tab is visible
 *  - reduced motion → a single rendered frame (frameloop="demand")
 *  - mobile → lower DPR, no antialiasing, fewer particles (callers decide)
 *  - transparent canvas; the night sky stays CSS, so the scene is cheap
 *  - R3F disposes geometries, materials and the GL context on unmount
 */
export function SceneCanvas({ children, className, camera, onCreated }) {
  const reduced = useReducedMotionPref();
  const mobile = useMediaQuery('(max-width: 760px)');
  const hostRef = useRef(null);
  const [inView, setInView] = useState(true);
  const [pageVisible, setPageVisible] = useState(true);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => setInView(entries.some((entry) => entry.isIntersecting)),
      { rootMargin: '180px 0px' },
    );
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onVisibility = () => setPageVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const frameloop = reduced ? 'demand' : inView && pageVisible ? 'always' : 'never';

  return (
    <div ref={hostRef} className={className} aria-hidden="true">
      <Canvas
        frameloop={frameloop}
        dpr={[1, mobile ? 1.3 : 1.75]}
        camera={camera || { position: [0, 0.12, 6.2], fov: 34, near: 0.1, far: 40 }}
        gl={{
          antialias: !mobile,
          alpha: true,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: false,
        }}
        style={{ opacity: ready ? 1 : 0, transition: 'opacity 900ms var(--ease-out)' }}
        onCreated={(state) => {
          state.gl.toneMapping = THREE.ACESFilmicToneMapping;
          state.gl.toneMappingExposure = 1.08;
          state.gl.setClearColor(0x000000, 0);
          setReady(true);
          onCreated?.(state);
        }}
      >
        {children}
      </Canvas>
    </div>
  );
}

export default SceneCanvas;
