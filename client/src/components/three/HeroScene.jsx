import { Component, Suspense, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SceneCanvas, supportsWebGL } from './SceneCanvas.jsx';
import { EnvelopeModel } from './EnvelopeModel.jsx';
import { useMediaQuery, useReducedMotionPref } from '../../hooks/index.js';
import s from './HeroScene.module.css';

/* ─────────────────────────────────────────────────────────────
   A field of slow stars and gold dust. Two Points objects, one
   buffer update per frame, no allocation inside the loop.
   ───────────────────────────────────────────────────────────── */
function StarDust({ count = 650 }) {
  const points = useRef(null);
  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      arr[i * 3] = (Math.random() - 0.5) * 14;
      arr[i * 3 + 1] = (Math.random() - 0.5) * 9;
      arr[i * 3 + 2] = -Math.random() * 9 - 0.5;
    }
    return arr;
  }, [count]);

  useFrame((_, delta) => {
    if (points.current) points.current.rotation.y += Math.min(delta, 0.05) * 0.008;
  });

  return (
    <points ref={points} raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        color="#f4e6c8"
        size={0.032}
        sizeAttenuation
        transparent
        opacity={0.78}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

function GoldDust({ count = 46, reduced = false }) {
  const geometry = useRef(null);
  const data = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 3.8;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 2.8;
      positions[i * 3 + 2] = Math.random() * 1.6 + 0.2;
      speeds[i] = Math.random() * 0.14 + 0.035;
    }
    return { positions, speeds };
  }, [count]);

  useFrame((_, delta) => {
    if (reduced || !geometry.current) return;
    const attr = geometry.current.attributes.position;
    const array = attr.array;
    const dt = Math.min(delta, 0.05);
    for (let i = 0; i < count; i += 1) {
      array[i * 3 + 1] += data.speeds[i] * dt;
      if (array[i * 3 + 1] > 1.6) {
        array[i * 3 + 1] = -1.5;
        array[i * 3] = (Math.random() - 0.5) * 3.8;
      }
    }
    attr.needsUpdate = true;
  });

  return (
    <points raycast={() => null}>
      <bufferGeometry ref={geometry}>
        <bufferAttribute attach="attributes-position" args={[data.positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        color="#e8c07a"
        size={0.055}
        sizeAttenuation
        transparent
        opacity={0.65}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

function OrbitRing() {
  const ring = useRef(null);
  useFrame((_, delta) => {
    if (ring.current) ring.current.rotation.z += Math.min(delta, 0.05) * 0.02;
  });
  return (
    <mesh ref={ring} position={[0, 0, -0.9]} rotation={[0.4, 0, 0]} raycast={() => null}>
      <torusGeometry args={[2.35, 0.0035, 8, 120]} />
      <meshBasicMaterial color="#e8c07a" transparent opacity={0.2} depthWrite={false} />
    </mesh>
  );
}

function Rig({ open, reduced, mobile, onToggle }) {
  return (
    <>
      <ambientLight intensity={0.62} color="#c9b99c" />
      <directionalLight position={[4, 5, 6]} intensity={2.5} color="#ffe4b8" />
      <pointLight position={[-3.2, 1.4, 2.6]} intensity={9} color="#8c96d8" distance={14} decay={2} />
      <pointLight position={[0.5, 2.6, 3.4]} intensity={22} color="#ffd39a" distance={12} decay={2} />
      <pointLight position={[0, 1.2, -3]} intensity={8} color="#e8c07a" distance={10} decay={2} />

      <StarDust count={mobile ? 280 : 680} />
      <OrbitRing />
      <GoldDust count={mobile ? 22 : 48} reduced={reduced} />

      <group position={[0, 0, 0]}>
        <EnvelopeModel
          open={open}
          reduced={reduced}
          onToggle={onToggle}
          scale={mobile ? 0.96 : 1.1}
        />
      </group>
    </>
  );
}

/* ─────────────────────────────────────────────────────────────
   Fallback — a static SVG envelope for no-WebGL, reduced data,
   or a failed GL context. It keeps the composition and brand.
   ───────────────────────────────────────────────────────────── */
function HeroFallback() {
  return (
    <div className={s.fallback} aria-hidden="true">
      <svg viewBox="0 0 360 240" className={s.fallbackEnvelope} focusable="false">
        <defs>
          <linearGradient id="ds-fb-body" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#faf5ea" />
            <stop offset="55%" stopColor="#f2ead8" />
            <stop offset="100%" stopColor="#e2d6bc" />
          </linearGradient>
          <linearGradient id="ds-fb-flap" x1="0" y1="0" x2="0.7" y2="1">
            <stop offset="0%" stopColor="#f5eede" />
            <stop offset="100%" stopColor="#ded2b6" />
          </linearGradient>
          <radialGradient id="ds-fb-seal" cx="34%" cy="30%" r="78%">
            <stop offset="0%" stopColor="#f8ddb0" />
            <stop offset="55%" stopColor="#e8c07a" />
            <stop offset="100%" stopColor="#c79348" />
          </radialGradient>
        </defs>
        <rect x="8" y="14" width="344" height="212" rx="18" fill="url(#ds-fb-body)" />
        <rect x="8" y="14" width="344" height="212" rx="18" fill="none" stroke="rgba(232,192,122,0.45)" strokeWidth="1.4" />
        <path d="M9 225 L180 150 L351 225" fill="none" stroke="rgba(43,38,32,0.16)" strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M9 25 L180 134 L351 25 Z" fill="url(#ds-fb-flap)" stroke="rgba(43,38,32,0.2)" strokeWidth="1.4" strokeLinejoin="round" />
        <circle cx="180" cy="149" r="25" fill="url(#ds-fb-seal)" />
        <circle cx="180" cy="149" r="25" fill="none" stroke="rgba(255,247,230,0.55)" strokeWidth="1.2" />
        <circle cx="180" cy="149" r="17" fill="none" stroke="rgba(120,84,32,0.3)" strokeWidth="1" />
        <path d="M180 138 L183.5 145.5 L191 149 L183.5 152.5 L180 160 L176.5 152.5 L169 149 L176.5 145.5 Z" fill="#fff8ea" opacity="0.92" />
      </svg>
    </div>
  );
}

class SceneErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    // A lost/blocked GL context must never take the page down.
    this.props.onFail?.();
  }

  render() {
    if (this.state.failed) return <HeroFallback />;
    return this.props.children;
  }
}

export default function HeroScene() {
  const reduced = useReducedMotionPref();
  const mobile = useMediaQuery('(max-width: 760px)');
  const [open, setOpen] = useState(false);
  const [webgl] = useState(() => supportsWebGL());

  if (!webgl) {
    return (
      <div className={s.scene}>
        <span className={s.glow} aria-hidden="true" />
        <HeroFallback />
      </div>
    );
  }

  const toggle = () => setOpen((value) => !value);

  return (
    <div className={s.scene}>
      <span className={s.glow} aria-hidden="true" />
      <span className={s.glowWarm} aria-hidden="true" />

      <SceneErrorBoundary>
        <SceneCanvas className={s.canvas}>
          <Suspense fallback={null}>
            <Rig open={open} reduced={reduced} mobile={mobile} onToggle={toggle} />
          </Suspense>
        </SceneCanvas>
      </SceneErrorBoundary>

      <div className={s.caption}>
        <span className={s.captionRule} aria-hidden="true" />
        <p className={s.captionText}>{open ? 'The seal is broken. The words are awake.' : 'A sealed letter, waiting for its moment.'}</p>
      </div>

      <button
        type="button"
        className={s.openButton}
        onClick={toggle}
        aria-pressed={open}
        aria-label={open ? 'Seal the envelope again' : 'Open the 3D envelope'}
      >
        <span className={s.openDot} aria-hidden="true" />
        {open ? 'Seal it again' : 'Open the envelope'}
      </button>
    </div>
  );
}
