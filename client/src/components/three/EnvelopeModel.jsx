import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/* ─────────────────────────────────────────────────────────────
   EnvelopeModel — the DearSpark letter, built from primitives.

   Everything is procedural: no textures, no external assets.
   Geometry and materials are memoised once and disposed on unmount.
   The envelope opens in three coordinated beats: the flap folds back,
   the letter rises, and the wax seal catches the light.
   ───────────────────────────────────────────────────────────── */

const COLORS = {
  paper: '#efe3ca',
  paperLight: '#f7efdd',
  paperShade: '#e3d5b8',
  paperDeep: '#d8c8a8',
  ink: '#6d6250',
  gold: '#e8c07a',
  goldDeep: '#b98a45',
  wax: '#b46f4e',
  waxDark: '#7d442c',
  star: '#f3d49a',
};

function roundedRectShape(width, height, radius) {
  const w = width / 2;
  const h = height / 2;
  const r = Math.min(radius, w, h);
  const shape = new THREE.Shape();
  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h);
  shape.quadraticCurveTo(w, -h, w, -h + r);
  shape.lineTo(w, h - r);
  shape.quadraticCurveTo(w, h, w - r, h);
  shape.lineTo(-w + r, h);
  shape.quadraticCurveTo(-w, h, -w, h - r);
  shape.lineTo(-w, -h + r);
  shape.quadraticCurveTo(-w, -h, -w + r, -h);
  return shape;
}

function panelGeometry(width, height, radius, depth = 0.05) {
  const geometry = new THREE.ExtrudeGeometry(roundedRectShape(width, height, radius), {
    depth,
    bevelEnabled: true,
    bevelSize: 0.014,
    bevelThickness: 0.014,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
}

function triangleGeometry(points) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();
  return new THREE.ShapeGeometry(shape);
}

function sparkShape(size = 1) {
  const shape = new THREE.Shape();
  const points = [
    [0, size],
    [0.2 * size, 0.2 * size],
    [size, 0],
    [0.2 * size, -0.2 * size],
    [0, -size],
    [-0.2 * size, -0.2 * size],
    [-size, 0],
    [-0.2 * size, 0.2 * size],
  ];
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();
  return shape;
}

function useDisposable(factory, deps) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const value = useMemo(factory, deps);
  useEffect(() => () => value?.dispose?.(), [value]);
  return value;
}

function GoldOutline({ points, opacity = 0.5 }) {
  const geometry = useDisposable(() => {
    const positions = [];
    for (let i = 0; i < points.length - 1; i += 1) {
      positions.push(points[i][0], points[i][1], points[i][2] ?? 0);
      positions.push(points[i + 1][0], points[i + 1][1], points[i + 1][2] ?? 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    return geo;
  }, [points]);

  return (
    <lineSegments geometry={geometry} raycast={() => null}>
      <lineBasicMaterial color={COLORS.gold} transparent opacity={opacity} depthWrite={false} />
    </lineSegments>
  );
}

export function EnvelopeModel({ open = false, reduced = false, onToggle, scale = 1.1 }) {
  const group = useRef(null);
  const flap = useRef(null);
  const paper = useRef(null);
  const seal = useRef(null);
  const sealGlow = useRef(null);
  const progress = useRef(0);

  const backGeometry = useDisposable(() => panelGeometry(2.6, 1.75, 0.07, 0.06), []);
  const paperGeometry = useDisposable(() => panelGeometry(2.16, 1.4, 0.035, 0.012), []);

  const leftGeometry = useDisposable(
    () => triangleGeometry([[-1.3, 0.875], [-1.3, -0.875], [0, 0.02]]),
    [],
  );
  const rightGeometry = useDisposable(
    () => triangleGeometry([[1.3, 0.875], [1.3, -0.875], [0, 0.02]]),
    [],
  );
  const pocketGeometry = useDisposable(
    () => triangleGeometry([[-1.3, -0.875], [1.3, -0.875], [0, 0.62]]),
    [],
  );
  const flapGeometry = useDisposable(
    () => triangleGeometry([[-1.3, 0], [1.3, 0], [0, -1.2]]),
    [],
  );
  const starGeometry = useDisposable(
    () =>
      new THREE.ExtrudeGeometry(sparkShape(1), {
        depth: 0.02,
        bevelEnabled: true,
        bevelSize: 0.006,
        bevelThickness: 0.006,
        bevelSegments: 1,
        curveSegments: 2,
      }),
    [],
  );

  // Pointer cursor, restored on unmount even if the pointer is still over us.
  useEffect(() => {
    return () => {
      document.body.style.cursor = '';
    };
  }, []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    const target = open ? 1 : 0;
    progress.current = THREE.MathUtils.damp(progress.current, target, reduced ? 18 : 3.4, dt);
    const p = progress.current;

    if (flap.current) {
      // The flap folds away from the camera and over the back of the envelope.
      flap.current.rotation.x = p * 2.42;
    }

    if (paper.current) {
      paper.current.position.y = p * 0.86;
      paper.current.position.z = 0.02 + p * 0.46;
      paper.current.rotation.x = p * -0.07;
      paper.current.rotation.z = p * 0.012;
    }

    if (seal.current) {
      seal.current.scale.setScalar(1 + Math.sin(t * 2.2) * 0.012);
    }

    if (sealGlow.current) {
      const mat = sealGlow.current.material;
      if (mat) mat.opacity = 0.16 + Math.sin(t * 1.6) * 0.05;
    }

    if (group.current) {
      const px = reduced ? 0 : state.pointer.x;
      const py = reduced ? 0 : state.pointer.y;
      const floatY = reduced ? 0 : Math.sin(t * 0.55) * 0.055;
      const floatZ = reduced ? 0 : Math.sin(t * 0.42 + 1.2) * 0.025;

      group.current.rotation.y = THREE.MathUtils.damp(
        group.current.rotation.y,
        -0.36 + px * 0.2,
        2.4,
        dt,
      );
      group.current.rotation.x = THREE.MathUtils.damp(
        group.current.rotation.x,
        -0.1 - py * 0.14,
        2.4,
        dt,
      );
      group.current.position.y = THREE.MathUtils.damp(
        group.current.position.y,
        -0.06 + floatY,
        2.2,
        dt,
      );
      group.current.position.z = floatZ;
    }
  });

  return (
    <group
      ref={group}
      scale={scale}
      rotation={[-0.1, -0.36, 0.015]}
      onPointerOver={(event) => {
        event.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = '';
      }}
      onClick={(event) => {
        event.stopPropagation();
        onToggle?.();
      }}
    >
      {/* Back of the envelope */}
      <mesh geometry={backGeometry} castShadow receiveShadow>
        <meshStandardMaterial color={COLORS.paper} roughness={0.86} metalness={0.02} />
      </mesh>

      {/* Gold hairline around the back panel */}
      <GoldOutline
        points={[
          [-1.3, 0.875, 0.005],
          [1.3, 0.875, 0.005],
          [1.3, -0.875, 0.005],
          [-1.3, -0.875, 0.005],
          [-1.3, 0.875, 0.005],
        ]}
        opacity={0.22}
      />

      {/* The letter itself — rises out when opened */}
      <group ref={paper}>
        <mesh geometry={paperGeometry} castShadow>
          <meshStandardMaterial color={COLORS.paperLight} roughness={0.92} metalness={0} />
        </mesh>

        {/* Ruled lines of handwriting, suggested rather than written */}
        {[0.34, 0.18, 0.02, -0.14, -0.3].map((y, i) => (
          <mesh key={y} position={[i === 4 ? 0.2 : 0, y, 0.026]}>
            <boxGeometry args={[i === 4 ? 1.05 : 1.48 - i * 0.08, 0.011, 0.002]} />
            <meshBasicMaterial color={COLORS.ink} transparent opacity={0.32} />
          </mesh>
        ))}

        {/* Signature flourish */}
        <mesh position={[0.46, -0.48, 0.027]} rotation={[0, 0, -0.06]}>
          <boxGeometry args={[0.5, 0.012, 0.002]} />
          <meshBasicMaterial color={COLORS.goldDeep} transparent opacity={0.55} />
        </mesh>
      </group>

      {/* Folded front pocket */}
      <mesh geometry={leftGeometry} position={[0, 0, 0.04]}>
        <meshStandardMaterial color={COLORS.paperShade} roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={rightGeometry} position={[0, 0, 0.045]}>
        <meshStandardMaterial color={COLORS.paperShade} roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={pocketGeometry} position={[0, 0, 0.055]}>
        <meshStandardMaterial color={COLORS.paperLight} roughness={0.88} side={THREE.DoubleSide} />
      </mesh>

      {/* Fold seams */}
      <GoldOutline points={[[-1.3, 0.875, 0.07], [0, 0.02, 0.07]]} opacity={0.16} />
      <GoldOutline points={[[1.3, 0.875, 0.07], [0, 0.02, 0.07]]} opacity={0.16} />
      <GoldOutline points={[[-1.3, -0.875, 0.07], [0, 0.62, 0.07]]} opacity={0.12} />
      <GoldOutline points={[[1.3, -0.875, 0.07], [0, 0.62, 0.07]]} opacity={0.12} />

      {/* Top flap, hinged along the top edge */}
      <group ref={flap} position={[0, 0.875, 0.06]}>
        <mesh geometry={flapGeometry} castShadow>
          <meshStandardMaterial
            color={COLORS.paperLight}
            roughness={0.87}
            metalness={0.02}
            side={THREE.DoubleSide}
          />
        </mesh>
        <GoldOutline
          points={[
            [-1.3, 0, 0.004],
            [0, -1.2, 0.004],
            [1.3, 0, 0.004],
          ]}
          opacity={0.24}
        />

        {/* Wax seal, pressed into the flap tip */}
        <group ref={seal} position={[0, -1.2, 0.055]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.225, 0.235, 0.075, 40]} />
            <meshStandardMaterial
              color={COLORS.wax}
              roughness={0.42}
              metalness={0.08}
              emissive={COLORS.waxDark}
              emissiveIntensity={0.14}
            />
          </mesh>

          <mesh position={[0, 0, 0.042]}>
            <torusGeometry args={[0.205, 0.011, 10, 48]} />
            <meshStandardMaterial
              color={COLORS.gold}
              roughness={0.3}
              metalness={0.75}
              emissive={COLORS.goldDeep}
              emissiveIntensity={0.22}
            />
          </mesh>

          <mesh geometry={starGeometry} position={[0, 0, 0.042]} scale={0.135}>
            <meshStandardMaterial
              color={COLORS.star}
              roughness={0.26}
              metalness={0.8}
              emissive={COLORS.gold}
              emissiveIntensity={0.3}
            />
          </mesh>

          {/* Soft halo behind the seal */}
          <mesh ref={sealGlow} position={[0, 0, -0.02]} raycast={() => null}>
            <circleGeometry args={[0.42, 40]} />
            <meshBasicMaterial
              color={COLORS.gold}
              transparent
              opacity={0.18}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        </group>
      </group>
    </group>
  );
}

export default EnvelopeModel;
