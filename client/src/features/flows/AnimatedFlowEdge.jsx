import { memo, useEffect, useRef } from 'react';
import { BaseEdge, getSmoothStepPath } from '@xyflow/react';

/**
 * Custom React Flow edge supporting progressive stroke-dashoffset drawing and
 * request (cyan) / response (emerald) SVG getPointAtLength packet animation.
 */
function AnimatedFlowEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  markerEnd,
  data,
}) {
  const pathRef = useRef(null);
  const overlayRef = useRef(null);
  const haloRef = useRef(null);
  const packetRef = useRef(null);

  const [edgePath] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 12,
  });

  const isInFlow = Boolean(data?.isInFlow);
  const isTraversed = Boolean(data?.isTraversed);
  const isActiveTransition = Boolean(data?.isActiveTransition);
  const activeDirection = data?.activeDirection === 'response' ? 'response' : 'request';
  const packetDurationMs = Number(data?.packetDurationMs) || 850;
  const reducedMotion = Boolean(data?.reducedMotion);
  const stepKey = data?.stepKey || '';

  const packetColor = activeDirection === 'response' ? '#34D399' : '#67E8F9';

  useEffect(() => {
    const pathEl = pathRef.current;
    const overlayEl = overlayRef.current;
    const haloEl = haloRef.current;
    const packetEl = packetRef.current;

    if (!isActiveTransition || !pathEl || !overlayEl) {
      return undefined;
    }

    let totalLen = 0;
    try {
      totalLen = pathEl.getTotalLength();
    } catch {
      totalLen = 0;
    }

    if (!totalLen || !Number.isFinite(totalLen)) {
      return undefined;
    }

    overlayEl.style.strokeDasharray = `${totalLen}`;

    const setPacketAt = (distance) => {
      if (!haloEl || !packetEl) return;
      try {
        const pt = pathEl.getPointAtLength(
          Math.max(0, Math.min(totalLen, distance))
        );
        haloEl.setAttribute('cx', String(pt.x));
        haloEl.setAttribute('cy', String(pt.y));
        packetEl.setAttribute('cx', String(pt.x));
        packetEl.setAttribute('cy', String(pt.y));
      } catch {
        // ignore detached SVG geometry errors
      }
    };

    if (reducedMotion) {
      overlayEl.style.strokeDashoffset = '0';
      setPacketAt(activeDirection === 'response' ? 0 : totalLen);
      return undefined;
    }

    let frameId = 0;
    let startTime = null;

    const tick = (now) => {
      if (startTime === null) {
        startTime = now;
      }
      const rawT = Math.min(1, (now - startTime) / packetDurationMs);
      // Smooth ease-in-out
      const t = rawT < 0.5 ? 2 * rawT * rawT : 1 - ((-2 * rawT + 2) ** 2) / 2;

      if (activeDirection === 'response') {
        overlayEl.style.strokeDashoffset = `${-totalLen * (1 - t)}`;
        setPacketAt(totalLen * (1 - t));
      } else {
        overlayEl.style.strokeDashoffset = `${totalLen * (1 - t)}`;
        setPacketAt(totalLen * t);
      }

      if (rawT < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);

    return () => {
      if (frameId) cancelAnimationFrame(frameId);
    };
  }, [
    isActiveTransition,
    activeDirection,
    packetDurationMs,
    reducedMotion,
    stepKey,
    edgePath,
  ]);

  return (
    <g>
      <BaseEdge id={id} path={edgePath} style={style} markerEnd={markerEnd} />

      <path
        ref={pathRef}
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={1}
      />

      {isInFlow && isTraversed && !isActiveTransition && (
        <path
          d={edgePath}
          fill="none"
          stroke={data?.lastDirection === 'response' ? '#34D399' : '#67E8F9'}
          strokeWidth={2.4}
          strokeOpacity={0.78}
          strokeLinecap="round"
        />
      )}

      {isActiveTransition && (
        <>
          <path
            ref={overlayRef}
            d={edgePath}
            fill="none"
            stroke={packetColor}
            strokeWidth={3}
            strokeLinecap="round"
            style={{
              filter: `drop-shadow(0 0 6px ${packetColor})`,
            }}
          />
          <circle
            ref={haloRef}
            r={10}
            cx={activeDirection === 'response' ? targetX : sourceX}
            cy={activeDirection === 'response' ? targetY : sourceY}
            fill={packetColor}
            fillOpacity={0.28}
          />
          <circle
            ref={packetRef}
            r={4.5}
            cx={activeDirection === 'response' ? targetX : sourceX}
            cy={activeDirection === 'response' ? targetY : sourceY}
            fill={packetColor}
            stroke="#FFFFFF"
            strokeWidth={1.4}
            style={{
              filter: `drop-shadow(0 0 8px ${packetColor})`,
            }}
          />
        </>
      )}
    </g>
  );
}

export default memo(AnimatedFlowEdge);
