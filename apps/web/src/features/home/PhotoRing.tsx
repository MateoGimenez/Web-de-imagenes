import { Grid, useTexture } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Color,
  DoubleSide,
  EdgesGeometry,
  type Group,
  MathUtils,
  PlaneGeometry,
  SRGBColorSpace,
  type Texture,
} from 'three';

/** Colores de la escena, tomados de los tokens (three no lee variables CSS). */
const NEON = new Color('#3fe0f2');
const VIOLET = new Color('#6a4dff');
const FOG = '#0b0d14';

const PANEL_W = 1.5;
const PANEL_H = 1.0;
const RADIUS = 3.1;

/**
 * Escena del inicio: las fotos de los últimos eventos flotan en un anillo que gira despacio
 * sobre una grilla de neón y se inclina siguiendo el puntero. Es decorativa (aria-hidden):
 * el contenido real está en el texto del hero y en la lista de eventos.
 *
 * - Con reduced motion queda quieta (sin giro ni seguimiento del puntero).
 * - Fuera de pantalla deja de dibujar (frameloop "never"): no gasta batería.
 */
export default function PhotoRing({ urls, reduced }: { urls: string[]; reduced: boolean }) {
  const wrapper = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const el = wrapper.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(Boolean(entry?.isIntersecting));
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, []);

  // Siempre 8 paneles: si hay menos fotos se repiten; sin fotos, paneles de luz.
  const slots = useMemo(() => {
    const count = 8;
    return Array.from({ length: count }, (_, i) =>
      urls.length ? (urls[i % urls.length] ?? null) : null,
    );
  }, [urls]);

  return (
    <div ref={wrapper} className="size-full" aria-hidden>
      <Canvas
        dpr={[1, 1.75]}
        camera={{ position: [0, 1.1, 7.2], fov: 42 }}
        frameloop={visible && !reduced ? 'always' : 'demand'}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      >
        <fog attach="fog" args={[FOG, 6.5, 14]} />
        <Suspense fallback={<Ring slots={slots.map(() => null)} reduced={reduced} />}>
          <Ring slots={slots} reduced={reduced} />
        </Suspense>
        <Grid
          position={[0, -1.25, 0]}
          args={[30, 30]}
          cellSize={0.5}
          cellThickness={0.6}
          cellColor={VIOLET}
          sectionSize={2.5}
          sectionThickness={1.1}
          sectionColor={NEON}
          fadeDistance={16}
          fadeStrength={1.6}
          infiniteGrid
        />
      </Canvas>
    </div>
  );
}

function Ring({ slots, reduced }: { slots: (string | null)[]; reduced: boolean }) {
  const group = useRef<Group>(null);
  const urls = useMemo(() => [...new Set(slots.filter((u): u is string => u !== null))], [slots]);

  useFrame((state, delta) => {
    const ring = group.current;
    if (!ring || reduced) return;
    ring.rotation.y += delta * 0.14;
    // Inclinación suave hacia el puntero (amortiguada: nunca salta).
    ring.rotation.x = MathUtils.damp(ring.rotation.x, state.pointer.y * 0.12, 3, delta);
    ring.rotation.z = MathUtils.damp(ring.rotation.z, -state.pointer.x * 0.06, 3, delta);
  });

  return (
    <group ref={group} rotation={[0.04, 0.4, 0]}>
      {urls.length > 0 ? (
        <TexturedPanels slots={slots} urls={urls} />
      ) : (
        slots.map((_, i) => <Panel key={i} index={i} count={slots.length} texture={null} />)
      )}
    </group>
  );
}

function TexturedPanels({ slots, urls }: { slots: (string | null)[]; urls: string[] }) {
  const textures = useTexture(urls, (loaded) => {
    for (const t of Array.isArray(loaded) ? loaded : [loaded]) t.colorSpace = SRGBColorSpace;
  });
  const byUrl = new Map(urls.map((u, i) => [u, textures[i] ?? null]));
  return (
    <>
      {slots.map((url, i) => (
        <Panel
          key={i}
          index={i}
          count={slots.length}
          texture={url ? (byUrl.get(url) ?? null) : null}
        />
      ))}
    </>
  );
}

const plane = new PlaneGeometry(PANEL_W, PANEL_H);
const edges = new EdgesGeometry(plane);

function Panel({
  index,
  count,
  texture,
}: {
  index: number;
  count: number;
  texture: Texture | null;
}) {
  const angle = (index / count) * Math.PI * 2;
  // Cada panel mira hacia afuera del anillo; alturas alternadas para que no sea una pared.
  const y = index % 2 === 0 ? 0.18 : -0.12;
  return (
    <group
      position={[Math.sin(angle) * RADIUS, y, Math.cos(angle) * RADIUS]}
      rotation={[0, angle, 0]}
    >
      <mesh geometry={plane}>
        {texture ? (
          <meshBasicMaterial map={texture} side={DoubleSide} toneMapped={false} />
        ) : (
          <meshBasicMaterial
            color={index % 3 === 0 ? NEON : VIOLET}
            transparent
            opacity={0.18}
            side={DoubleSide}
          />
        )}
      </mesh>
      <lineSegments geometry={edges}>
        <lineBasicMaterial color={NEON} transparent opacity={0.7} />
      </lineSegments>
    </group>
  );
}
