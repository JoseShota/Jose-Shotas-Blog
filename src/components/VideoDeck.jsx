import React, { useState, useRef } from 'react';
import { motion, MotionConfig, useMotionValue, useTransform } from 'framer-motion';

// --- The Swipeable Card ---
const Card = ({ video, index, total, onSwipe, isFront, onExpand, lang }) => {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-200, 200], [-10, 10]); 
  const opacity = useTransform(x, [-200, -100, 0, 100, 200], [0, 1, 1, 1, 0]); 
  
  // The Gatekeeper: Tracks if we are currently dragging
  const isDragging = useRef(false);
  const obra = video.imagenes?.[0]; // las fotos se ven completas, con su propia forma

  return (
    <motion.div
      style={{
        zIndex: total - index,
        x: isFront ? x : 0,
        /* If front, use the drag rotate. 
           If back, alternate rotation based on index for a "messy" fan look. */
        rotate: isFront 
          ? rotate 
          : (index % 2 === 0 ? 1 : -1) * (index * 2),
        opacity: isFront ? opacity : 1 - index * 0.1, 
        scale: 1 - index * 0.05,
        y: index * 15,
        cursor: 'grab',
        /* Horizontal drags move the card; vertical ones still scroll the page */
        touchAction: 'pan-y'
      }}
      
      drag={isFront ? 'x' : false} 
      
      /* WIDE CONSTRAINTS: Allows the card to move freely so physics can detect "Drag" vs "Tap" */
      dragConstraints={{ left: -1000, right: 1000 }}
      dragElastic={1}

      /* 1. LOCK: When drag starts, we raise the flag */
      onDragStart={() => {
        isDragging.current = true;
      }}

      /* 2. UNLOCK: When drag ends, we check for swipe AND lower the flag */
      onDragEnd={(event, info) => {
        // If dragged far enough, trigger the swipe action
        if (Math.abs(info.offset.x) > 100) {
          onSwipe(info.offset.x > 0 ? -1 : 1);
        }
        
        // We wait a tiny bit (150ms) before allowing clicks again.
        // This stops the "Tap" event from firing immediately after you let go.
        setTimeout(() => {
            isDragging.current = false;
        }, 150);
      }}

      /* 3. CHECK: Only expand if we were NOT dragging */
      onTap={() => { 
        if(!isDragging.current && isFront) {
            onExpand(); 
        }
      }}
      
      transition={{ type: "spring", stiffness: 260, damping: 20 }}
      className="cueva-card deck-card"
      {...(isFront
        ? { role: 'button', tabIndex: 0, 'aria-label': `${lang === 'es' ? 'Ver' : 'Watch'}: ${video.titulo}` }
        : { inert: true, tabIndex: -1 })}
    >
      <div className="card-inner">
        <div className="card-header">
           <span className="cueva-mono cueva-accent text-xs">{lang === 'es' ? 'PIEZA' : 'ITEM'} No. {String(video.n).padStart(2, '0')}</span>
        </div>

        <div className={`video-container ${obra ? 'is-foto' : ''} ${obra && obra.w > obra.h * 1.4 ? 'es-ancha' : ''}`} style={obra && { '--forma': obra.w / obra.h }}>
            {/* THUMBNAIL ONLY - Massive speed boost */}
            <img 
                src={video.imagen}
                alt=""
                className="video-thumb"
            />
            {(video.tipo === 'video' || video.formato === 'reel') && <div className="play-overlay">▶</div>}
        </div>

        <div className="card-content">
          <h3 className="cueva-mono cueva-text text-lg mb-2 cueva-clamp-2">{video.titulo}</h3>
          {/* Clamp still useful for preview, full text is in expanded view */}
          <p className="cueva-muted cueva-mono text-sm deck-desc" lang={video.idioma}>
            {video.texto}
          </p>
        </div>
        
        <div className="card-footer">
            <span className="cueva-mono cueva-accent text-xs">
                {isFront ? (lang === 'es' ? '[ TOCA PARA VER / DESLIZA >> ]' : '[ TAP TO INSPECT / SWIPE >> ]') : (lang === 'es' ? 'EN ESPERA' : 'LOCKED')}
            </span>
        </div>
      </div>
    </motion.div>
  );
};

// --- Main Container ---
// La página ya trae la lista completa (VideosView.astro); al construir el sitio bastan las primeras
const todas = () => JSON.parse(document.querySelector('[data-piezas]').textContent).piezas;

export default function VideoDeck({ primeras = [], total = 0, lang = 'es' }) {
  const [cards, setCards] = useState(() => (typeof document === 'undefined' ? primeras : todas()));
  const es = lang === 'es';

  // dir 1 = siguiente, -1 = anterior
  const move = (dir) => setCards((c) => (dir > 0 ? [...c.slice(1), c[0]] : [c[c.length - 1], ...c.slice(0, -1)]));
  // El video se abre en la misma ventana que usa la sala (VideoDialog.astro)
  const open = (video) => window.dispatchEvent(new CustomEvent('museo:abrir', { detail: { pieza: video, reproducir: true } }));
  const front = cards[0];

  return (
    <MotionConfig reducedMotion="user">
    <div className="deck-wrapper">
        <div className="deck-container">
            {cards.map((video, index) => {
                if (index > 2) return null; 
                return (
                    <Card 
                        key={video.id} 
                        video={video} 
                        index={index} 
                        total={cards.length}
                        isFront={index === 0}
                        onSwipe={move}
                        onExpand={() => open(video)}
                        lang={lang}
                    />
                );
            })}
        </div>
        
        <div className="deck-controls">
          <button type="button" onClick={() => move(-1)}>← {es ? 'Anterior' : 'Previous'}</button>
          <span role="status">
            {String(front?.n ?? 0).padStart(2, '0')} / {String(total).padStart(2, '0')}
            <span className="sr-only">: {front?.titulo}</span>
          </span>
          <button type="button" onClick={() => move(1)}>{es ? 'Siguiente' : 'Next'} →</button>
        </div>

        <style>{`
            .deck-wrapper { display: flex; flex-direction: column; align-items: center; gap: 2.6rem; }
            .deck-container {
                position: relative;
                width: 85%;
                max-width: 340px; 
                --carta: clamp(350px, 100dvh - 25rem, 520px);
                height: var(--carta);
            }
            .deck-card {
                position: absolute;
                width: 100%;
                height: 100%;
                border-radius: 12px;
                overflow: hidden;
                box-shadow: 0 10px 30px rgba(0,0,0,0.5);
            }
            /* Solid background as requested (No Transparency) */
            .card-inner {
                display: flex;
                flex-direction: column;
                height: 100%;
                padding: 15px;
                background: #080808; 
            }

            .card-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 10px;
                height: 20px;
            }

            .video-container {
                position: relative;
                width: 100%;
                aspect-ratio: 16/9;
                background: #000;
                margin-bottom: 15px;
                border: 1px solid #333;
                display: flex;
                align-items: center;
                justify-content: center;
                overflow: hidden;
            }
            .video-container.is-foto { width: min(100%, (var(--carta) - 13.8rem) * var(--forma)); aspect-ratio: var(--forma); margin-inline: auto; flex: none; }
            .video-container.is-foto + .card-content .deck-desc { -webkit-line-clamp: 3; }
            @media (min-height: 900px) { .video-container.es-ancha + .card-content .deck-desc { -webkit-line-clamp: 8; } }
            .video-thumb {
                width: 100%;
                height: 100%;
                object-fit: cover;
                opacity: 0.8;
            }
            .play-overlay {
                position: absolute;
                font-size: 2rem;
                color: var(--color-highlight);
                text-shadow: 0 0 10px rgba(0,0,0,0.8);
            }

            .card-content {
                flex-grow: 1;
                overflow: hidden;
            }

            .card-footer {
                margin-top: auto;
                text-align: center;
                padding-top: 10px;
                border-top: 1px dashed var(--color-text-accent);
            }

            .deck-desc { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 9; overflow: hidden; line-height: 1.55; }
            .deck-controls { display: flex; align-items: center; justify-content: space-between; width: 85%; max-width: 340px; font-size: 0.8rem; color: var(--color-text-accent); }
            .deck-controls button {
                min-height: 44px; padding: 0 0.7rem; background: none; border: 1px solid var(--color-line);
                color: var(--color-text-light); font: inherit; text-transform: uppercase; cursor: pointer;
            }
            .deck-controls button:hover { border-color: var(--color-highlight); color: var(--color-highlight); }
        `}</style>
    </div>
    </MotionConfig>
  );
}