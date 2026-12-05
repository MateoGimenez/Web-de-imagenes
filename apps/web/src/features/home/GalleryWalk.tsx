import { Canvas, useFrame } from '@react-three/fiber';
import type { MotionValue } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import {
  BoxGeometry,
  CanvasTexture,
  Color,
  type Object3D,
  MathUtils,
  type Mesh,
  type MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
} from 'three';

/** Una copia colgada: su foto, la cartela y adónde lleva el clic (null = ilustrativa). */
export interface WallPrint {
  key: string;
  url: string | null;
  title: string;
  meta: string;
  href: string | null;
}

/*
 * Geometría de la sala (unidades ≈ metros). La pared de las copias es la derecha del corredor;
 * la cámara camina por el centro mirando en diagonal hacia ella.
 */
const WALL_X = 2.6;
const EYE_Y = 1.55;
const SPACING = 3.1;
const START_Z = 3.2;
const LOOK_AHEAD = 2.4;
const PRINT_MAX_W = 1.9;
const PRINT_MAX_H = 1.3;
const MAT = 0.09;
/** Cuánto camina la cámara al entrar a la página (desde atrás del corredor). */
const ENTRANCE_DISTANCE = 4.5;

/**
 * Colores de la sala (three no lee variables CSS): pared, cemento, grafito del riel. De noche
 * (tema oscuro) la sala queda en penumbra y los marcos blancos y el charco de luz resaltan.
 */
interface Palette {
  wall: Color;
  far: Color;
  floor: Color;
  skirting: Color;
  ceiling: Color;
  rail: Color;
  frame: Color;
  empty: Color;
}
const DAY: Palette = {
  wall: new Color('#e6e8eb'),
  far: new Color('#d9dce0'),
  floor: new Color('#c9ccd0'),
  skirting: new Color('#bcc0c5'),
  ceiling: new Color('#f2f3f5'),
  rail: new Color('#2a2c2f'),
  frame: new Color('#fbfbfa'),
  empty: new Color('#cdd0d4'),
};
const NIGHT: Palette = {
  wall: new Color('#1e2023'),
  far: new Color('#17191b'),
  floor: new Color('#121315'),
  skirting: new Color('#2b2d30'),
  ceiling: new Color('#1a1c1e'),
  rail: new Color('#08090a'),
  frame: new Color('#ecedef'),
  empty: new Color('#33363a'),
};

/**
 * La galería del inicio: un corredor blanco con las copias de los eventos colgadas. Con el
 * scroll (`progress`, de 0 a 1) la cámara camina por la sala; la copia en foco recibe la luz del
 * riel y las demás quedan en penumbra. Es decorativa para los lectores de pantalla: el mismo
 * contenido está en la lista de eventos y en la cartela HTML que acompaña la escena.
 */
export default function GalleryWalk({
  prints,
  progress,
  reduced,
  dark = false,
  onFocus,
  onSelect,
}: {
  prints: WallPrint[];
  progress: MotionValue<number>;
  reduced: boolean;
  dark?: boolean;
  onFocus: (index: number) => void;
  onSelect: (href: string) => void;
}) {
  const palette = dark ? NIGHT : DAY;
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

  return (
    // Al entrar se encienden las luces de la sala (CSS: lights-on) y la cámara llega caminando
    // desde atrás del corredor (Walker la amortigua hasta START_Z).
    <div ref={wrapper} aria-hidden className="size-full motion-safe:animate-lights-on">
      <Canvas
        dpr={[1, 1.75]}
        camera={{
          position: [0, EYE_Y, reduced ? START_Z : START_Z + ENTRANCE_DISTANCE],
          fov: 50,
          near: 0.1,
          far: 60,
        }}
        frameloop={visible && !reduced ? 'always' : 'demand'}
        gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
      >
        <color attach="background" args={[palette.wall]} />
        <fog attach="fog" args={[palette.wall, 9, 26]} />
        <Room length={prints.length * SPACING + 10} palette={palette} />
        {prints.map((print, i) => (
          <Print key={print.key} print={print} index={i} palette={palette} onSelect={onSelect} />
        ))}
        <Walker count={prints.length} progress={progress} reduced={reduced} onFocus={onFocus} />
      </Canvas>
    </div>
  );
}

/** Pared, piso, techo y el riel de luces que acompaña las copias. */
function Room({ length, palette }: { length: number; palette: Palette }) {
  const midZ = START_Z - length / 2 + 4;
  return (
    <group>
      {/* Pared de las copias (mira hacia el corredor). */}
      <mesh position={[WALL_X, 2, midZ]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[length, 4]} />
        <meshBasicMaterial color={palette.wall} />
      </mesh>
      {/* Pared de enfrente, más lejos y más oscura: da profundidad sin competir. */}
      <mesh position={[-3.4, 2, midZ]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[length, 4]} />
        <meshBasicMaterial color={palette.far} />
      </mesh>
      <mesh position={[0, 0, midZ]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[12, length]} />
        <meshBasicMaterial color={palette.floor} />
      </mesh>
      {/* Zócalo: una línea gris donde la pared toca el piso. */}
      <mesh position={[WALL_X - 0.01, 0.05, midZ]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[length, 0.1]} />
        <meshBasicMaterial color={palette.skirting} />
      </mesh>
      <mesh position={[0, 3.6, midZ]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[12, length]} />
        <meshBasicMaterial color={palette.ceiling} />
      </mesh>
      {/* Riel de luces. */}
      <mesh position={[WALL_X - 1.1, 3.5, midZ]}>
        <boxGeometry args={[0.05, 0.05, length]} />
        <meshBasicMaterial color={palette.rail} />
      </mesh>
    </group>
  );
}

/** Textura de una URL con CORS; null mientras carga o si falla (la copia queda gris). */
function usePrintTexture(url: string | null): Texture | null {
  const [texture, setTexture] = useState<Texture | null>(null);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    const loader = new TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      url,
      (loaded) => {
        loaded.colorSpace = SRGBColorSpace;
        loaded.anisotropy = 4;
        if (alive) setTexture(loaded);
        else loaded.dispose();
      },
      undefined,
      () => {
        // Sin la foto, la copia queda en blanco: la escena sigue.
      },
    );
    return () => {
      alive = false;
    };
  }, [url]);
  useEffect(() => () => texture?.dispose(), [texture]);
  return texture;
}

/** Sombra suave de la copia sobre la pared (rectángulo desenfocado, pintado una vez). */
const shadowTexture = (() => {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.filter = 'blur(18px)';
  ctx.fillStyle = 'rgba(30, 28, 24, 0.55)';
  ctx.fillRect(48, 44, 160, 112);
  return new CanvasTexture(canvas);
})();

/** Charco de luz del riel sobre la pared (degradado radial, pintado una vez). */
const poolTexture = (() => {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(128, 70, 4, 128, 110, 128);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new CanvasTexture(canvas);
})();

/** Cartela impresa: título y datos en Archivo, pintados en un canvas (sin fuentes externas). */
function cartelaTexture(title: string, meta: string): CanvasTexture | null {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 512, 320);
  ctx.fillStyle = '#2a2c2f';
  ctx.font = '600 44px "Archivo Variable", system-ui, sans-serif';
  const words = title.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > 440 && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  lines.push(line);
  lines.slice(0, 3).forEach((l, i) => {
    ctx.fillText(l, 36, 78 + i * 54);
  });
  ctx.fillStyle = '#62666b';
  ctx.font = '500 32px "Archivo Variable", system-ui, sans-serif';
  ctx.fillText(meta, 36, 278);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

const unitPlane = new PlaneGeometry(1, 1);
const frameBox = new BoxGeometry(1, 1, 1);

function Print({
  print,
  index,
  palette,
  onSelect,
}: {
  print: WallPrint;
  index: number;
  palette: Palette;
  onSelect: (href: string) => void;
}) {
  const texture = usePrintTexture(print.url);
  const photo = useRef<Mesh>(null);
  const pool = useRef<Mesh>(null);
  const [cartela, setCartela] = useState<CanvasTexture | null>(null);

  // La cartela se pinta cuando la fuente ya cargó (si no, saldría en la del sistema).
  useEffect(() => {
    let alive = true;
    let made: CanvasTexture | null = null;
    void document.fonts.ready.then(() => {
      if (!alive) return;
      made = cartelaTexture(print.title, print.meta);
      setCartela(made);
    });
    return () => {
      alive = false;
      made?.dispose();
    };
  }, [print.title, print.meta]);

  const image = texture?.image as { width: number; height: number } | undefined;
  const aspect = image ? image.width / image.height : 3 / 2;
  const w = Math.min(PRINT_MAX_W, PRINT_MAX_H * aspect);
  const h = w / aspect;
  const z = -index * SPACING;

  // La luz de foco se anima desde Walker a través de userData (sin re-render por cuadro).
  useFrame(() => {
    const focus = (photo.current?.parent?.userData.focus as number | undefined) ?? 0;
    const photoMat = photo.current?.material as MeshBasicMaterial | undefined;
    if (photoMat) photoMat.color.setScalar(0.48 + 0.52 * focus);
    const poolMat = pool.current?.material as MeshBasicMaterial | undefined;
    if (poolMat) poolMat.opacity = 0.05 + 0.95 * focus;
  });

  const clickable = print.href !== null;
  return (
    <group
      name="print"
      position={[WALL_X - 0.02, EYE_Y, z]}
      rotation={[0, -Math.PI / 2, 0]}
      userData={{ focus: 0, index }}
    >
      <mesh ref={pool} geometry={unitPlane} position={[0, 0.55, -0.015]} scale={[w * 2.4, 2.6, 1]}>
        <meshBasicMaterial map={poolTexture} transparent depthWrite={false} opacity={0.05} />
      </mesh>
      <mesh
        geometry={unitPlane}
        position={[0.07, -0.08, -0.012]}
        scale={[w + MAT * 2 + 0.5, h + MAT * 2 + 0.5, 1]}
      >
        <meshBasicMaterial map={shadowTexture} transparent depthWrite={false} />
      </mesh>
      <group
        onClick={(event) => {
          event.stopPropagation();
          if (print.href) onSelect(print.href);
        }}
        onPointerOver={() => {
          if (clickable) document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          document.body.style.cursor = '';
        }}
      >
        <mesh geometry={frameBox} scale={[w + MAT * 2, h + MAT * 2, 0.035]}>
          <meshBasicMaterial color={palette.frame} />
        </mesh>
        <mesh ref={photo} geometry={unitPlane} position={[0, 0, 0.019]} scale={[w, h, 1]}>
          {texture ? (
            <meshBasicMaterial map={texture} toneMapped={false} />
          ) : (
            <meshBasicMaterial color={palette.empty} />
          )}
        </mesh>
      </group>
      {cartela && (
        <mesh
          geometry={unitPlane}
          position={[w / 2 + MAT + 0.34, -h / 2 + 0.12, 0.004]}
          scale={[0.42, 0.2625, 1]}
        >
          <meshBasicMaterial map={cartela} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

/**
 * La cámara: avanza por el corredor según el scroll (amortiguada, nunca salta), gira un poco
 * hacia la pared y sigue apenas al puntero. Decide qué copia está en foco.
 */
function Walker({
  count,
  progress,
  reduced,
  onFocus,
}: {
  count: number;
  progress: MotionValue<number>;
  reduced: boolean;
  onFocus: (index: number) => void;
}) {
  const lastFocus = useRef(-1);
  // Las copias se buscan en la escena desde el cuadro (no en render): cambian si cambia la cantidad.
  const prints = useRef<{ count: number; list: Object3D[] }>({ count: -1, list: [] });

  useFrame((state, delta) => {
    const { camera, scene } = state;
    if (prints.current.count !== count) {
      const list: Object3D[] = [];
      scene.traverse((o) => {
        if (o.name === 'print') list.push(o);
      });
      prints.current = { count, list };
    }
    const span = Math.max(0, (count - 1) * SPACING);
    const target = START_Z - progress.get() * span;
    const z = reduced ? START_Z : MathUtils.damp(camera.position.z, target, 4, delta);
    camera.position.z = z;
    camera.position.x = reduced
      ? 0
      : MathUtils.damp(camera.position.x, state.pointer.x * 0.25, 3, delta);
    camera.position.y = EYE_Y + (reduced ? 0 : state.pointer.y * 0.08);
    // Mira en diagonal hacia la pared, un poco adelante.
    camera.lookAt(WALL_X * 0.95, EYE_Y - 0.05, z - LOOK_AHEAD - 0.6);

    // Foco: la copia más cercana al punto que mira la cámara.
    const lookZ = z - LOOK_AHEAD - 0.6;
    let best = 0;
    let bestDist = Infinity;
    for (const print of prints.current.list) {
      const index = print.userData.index as number;
      const dist = Math.abs(print.position.z - lookZ);
      const focus = MathUtils.clamp(1 - dist / SPACING, 0, 1);
      const current = print.userData.focus as number;
      print.userData.focus = reduced ? focus : MathUtils.damp(current, focus, 6, delta);
      if (dist < bestDist) {
        bestDist = dist;
        best = index;
      }
    }
    if (best !== lastFocus.current) {
      lastFocus.current = best;
      onFocus(best);
    }
  });
  return null;
}
