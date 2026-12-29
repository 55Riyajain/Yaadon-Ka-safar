import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Move,
  Plus,
  RotateCcw,
  Rows3,
  Columns3,
  UserPlus,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Button } from './Button';
import {
  computeDerivedCousins,
  computeGenerationLevels,
  formatLifespan,
  getGenerationMeta,
} from './family/familyTreeUtils';

export function FamilyTree({
  members = [],
  relationships = [],
  derivedCousins: derivedCousinsProp,
  memories = [],
  photos = [],
  selectedId = '',
  onSelectMember,
  onOpenAddMember,
}) {
  const viewportRef = useRef(null);
  const canvasRef = useRef(null);
  const nodeRefs = useRef(new Map());
  const dragStateRef = useRef({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const [lines, setLines] = useState([]);
  const [collapsed, setCollapsed] = useState({});
  const [layout, setLayout] = useState('vertical'); // vertical | horizontal
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const generationLevels = useMemo(
    () => computeGenerationLevels(members, relationships),
    [members, relationships]
  );

  const derivedCousins = useMemo(
    () => derivedCousinsProp || computeDerivedCousins(members, relationships),
    [derivedCousinsProp, members, relationships]
  );

  const groupedTiers = useMemo(() => {
    const byLevel = new Map();
    for (const m of members) {
      const lvl = generationLevels[m.id] || 1;
      if (!byLevel.has(lvl)) byLevel.set(lvl, []);
      byLevel.get(lvl).push(m);
    }
    const sortedKeys = Array.from(byLevel.keys()).sort((a, b) => a - b);
    const total = sortedKeys.length;
    return sortedKeys.map((lvl, idx) => {
      const meta = getGenerationMeta(idx + 1, total);
      return {
        key: `gen-${lvl}`,
        level: lvl,
        label: meta.label,
        hint: meta.hint,
        presetName:
          total >= 5
            ? idx === 0
              ? 'Great-Grandparents'
              : idx === 1
                ? 'Grandparents'
                : idx === 2
                  ? 'Parents'
                  : idx === 3
                    ? 'Younger Generation'
                    : 'Children & Grandchildren'
            : idx === 0
              ? 'Grandparents'
              : idx === 1
                ? 'Parents'
                : idx === 2
                  ? 'Younger Generation'
                  : 'Children & Grandchildren',
        members: byLevel.get(lvl) || [],
      };
    });
  }, [members, generationLevels]);

  // Compute SVG relationship connectors in unscaled canvas coordinates
  useEffect(() => {
    const computeLines = () => {
      const root = canvasRef.current;
      if (!root) return;
      const rootRect = root.getBoundingClientRect();
      const invZoom = zoom > 0 ? 1 / zoom : 1;
      const next = [];

      const toLocal = (rect) => ({
        left: (rect.left - rootRect.left) * invZoom,
        right: (rect.right - rootRect.left) * invZoom,
        top: (rect.top - rootRect.top) * invZoom,
        bottom: (rect.bottom - rootRect.top) * invZoom,
        cx: (rect.left + rect.width / 2 - rootRect.left) * invZoom,
        cy: (rect.top + rect.height / 2 - rootRect.top) * invZoom,
      });

      for (const edge of relationships) {
        const fromEl = nodeRefs.current.get(edge.fromMemberId);
        const toEl = nodeRefs.current.get(edge.toMemberId);
        if (!fromEl || !toEl) continue;

        const a = toLocal(fromEl.getBoundingClientRect());
        const b = toLocal(toEl.getBoundingClientRect());

        if (edge.type === 'spouse' || edge.type === 'sibling') {
          if (layout === 'vertical') {
            const sameRow = Math.abs(a.cy - b.cy) < 70;
            const x1 = sameRow ? (a.cx < b.cx ? a.right : a.left) : a.cx;
            const x2 = sameRow ? (a.cx < b.cx ? b.left : b.right) : b.cx;
            const midY = sameRow
              ? Math.min(a.cy, b.cy) - (edge.type === 'sibling' ? 20 : 0)
              : (a.cy + b.cy) / 2;
            next.push({
              id: edge.id,
              type: edge.type,
              d:
                sameRow && edge.type === 'spouse'
                  ? `M ${x1} ${a.cy} L ${x2} ${b.cy}`
                  : `M ${x1} ${a.cy} Q ${(x1 + x2) / 2} ${midY} ${x2} ${b.cy}`,
            });
          } else {
            const sameCol = Math.abs(a.cx - b.cx) < 70;
            const y1 = sameCol ? (a.cy < b.cy ? a.bottom : a.top) : a.cy;
            const y2 = sameCol ? (a.cy < b.cy ? b.top : b.bottom) : b.cy;
            const midX = sameCol
              ? Math.min(a.cx, b.cx) - (edge.type === 'sibling' ? 18 : 0)
              : (a.cx + b.cx) / 2;
            next.push({
              id: edge.id,
              type: edge.type,
              d:
                sameCol && edge.type === 'spouse'
                  ? `M ${a.cx} ${y1} L ${b.cx} ${y2}`
                  : `M ${a.cx} ${y1} Q ${midX} ${(y1 + y2) / 2} ${b.cx} ${y2}`,
            });
          }
        } else if (layout === 'vertical') {
          const startY = a.cy < b.cy ? a.bottom : a.top;
          const endY = a.cy < b.cy ? b.top : b.bottom;
          const midY = (startY + endY) / 2;
          next.push({
            id: edge.id,
            type: edge.type,
            d: `M ${a.cx} ${startY} C ${a.cx} ${midY}, ${b.cx} ${midY}, ${b.cx} ${endY}`,
          });
        } else {
          const startX = a.cx < b.cx ? a.right : a.left;
          const endX = a.cx < b.cx ? b.left : b.right;
          const midX = (startX + endX) / 2;
          next.push({
            id: edge.id,
            type: edge.type,
            d: `M ${startX} ${a.cy} C ${midX} ${a.cy}, ${midX} ${b.cy}, ${endX} ${b.cy}`,
          });
        }
      }

      // Dashed lavender cousin lines derived deterministically from parent + sibling edges
      for (const cousin of derivedCousins) {
        const aEl = nodeRefs.current.get(cousin.memberAId);
        const bEl = nodeRefs.current.get(cousin.memberBId);
        if (!aEl || !bEl) continue;
        const a = toLocal(aEl.getBoundingClientRect());
        const b = toLocal(bEl.getBoundingClientRect());
        const arcOffset = layout === 'vertical' ? -30 : -24;
        next.push({
          id: cousin.id || `cousin-${cousin.memberAId}-${cousin.memberBId}`,
          type: 'cousin',
          d:
            layout === 'vertical'
              ? `M ${a.cx} ${a.top} Q ${(a.cx + b.cx) / 2} ${Math.min(a.top, b.top) + arcOffset} ${b.cx} ${b.top}`
              : `M ${a.left} ${a.cy} Q ${Math.min(a.left, b.left) + arcOffset} ${(a.cy + b.cy) / 2} ${b.left} ${b.cy}`,
        });
      }

      setLines(next);
    };

    const raf = requestAnimationFrame(computeLines);
    window.addEventListener('resize', computeLines);
    const observer =
      typeof ResizeObserver !== 'undefined' && canvasRef.current
        ? new ResizeObserver(computeLines)
        : null;
    if (observer && canvasRef.current) observer.observe(canvasRef.current);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', computeLines);
      observer?.disconnect();
    };
  }, [relationships, derivedCousins, groupedTiers, collapsed, members, layout, zoom]);

  const handlePointerDown = (e) => {
    if (e.target.closest('button')) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
    setIsDragging(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!dragStateRef.current.active) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    setPan({
      x: dragStateRef.current.origX + dx,
      y: dragStateRef.current.origY + dy,
    });
  };

  const handlePointerUp = () => {
    dragStateRef.current.active = false;
    setIsDragging(false);
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  if (members.length === 0) {
    return (
      <div className="rounded-3xl bg-warm-white border border-beige-border py-14 px-6 text-center space-y-5 shadow-[0_4px_24px_-12px_rgba(43,31,22,0.1)]">
        <h2 className="font-serif text-2xl sm:text-3xl text-plum-ink font-medium">
          Grow your interactive family tree
        </h2>
        <p className="text-sm text-umber max-w-lg mx-auto leading-relaxed">
          Start with grandparents, parents, or yourself. Connect parents, spouses, siblings, and children so your tree dynamically organizes every generation and discovers cousins automatically.
        </p>
        <div className="flex flex-wrap justify-center gap-2.5 pt-1">
          {['Grandparents', 'Parents', 'Younger Generation', 'Children & Grandchildren'].map((tier) => (
            <Button
              key={tier}
              variant={tier === 'Grandparents' ? 'primary' : 'outline'}
              size="sm"
              onClick={() => onOpenAddMember?.(tier)}
              className={tier === 'Grandparents' ? '!bg-lavender hover:!bg-lavender-hover' : ''}
            >
              <Plus className="w-3.5 h-3.5" />
              Add {tier === 'Younger Generation' ? 'Sibling / Cousin' : tier.replace(/s$/, '')}
            </Button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Interactive Toolbar & Legend */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-2xl bg-warm-white border border-beige-border px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-taupe">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-5 h-0.5 bg-chestnut/70 inline-block" /> Parent / Child
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-5 h-0.5 bg-sienna inline-block" /> Spouse
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-5 h-0.5 border-t-2 border-dashed border-taupe inline-block" /> Sibling
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-5 h-0.5 border-t-2 border-dotted border-lavender inline-block" /> Cousin
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Layout Toggle */}
          <div className="inline-flex p-1 rounded-xl bg-beige border border-beige-border">
            <button
              type="button"
              onClick={() => {
                setLayout('vertical');
                resetView();
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                layout === 'vertical'
                  ? 'bg-warm-white text-plum-ink shadow-xs'
                  : 'text-taupe hover:text-plum-ink'
              }`}
            >
              <Rows3 className="w-3.5 h-3.5" />
              Vertical
            </button>
            <button
              type="button"
              onClick={() => {
                setLayout('horizontal');
                resetView();
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                layout === 'horizontal'
                  ? 'bg-warm-white text-plum-ink shadow-xs'
                  : 'text-taupe hover:text-plum-ink'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              Horizontal
            </button>
          </div>

          {/* Zoom Controls */}
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-beige border border-beige-border">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.55, +(z - 0.15).toFixed(2)))}
              aria-label="Zoom out"
              className="p-1.5 rounded-lg text-plum-ink hover:bg-warm-white cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-medium text-plum-ink tabular-nums px-1.5 min-w-[42px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.65, +(z + 0.15).toFixed(2)))}
              aria-label="Zoom in"
              className="p-1.5 rounded-lg text-plum-ink hover:bg-warm-white cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={resetView}
              aria-label="Reset zoom and pan"
              className="p-1.5 rounded-lg text-taupe hover:text-plum-ink hover:bg-warm-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Pan & Zoom Viewport */}
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative overflow-hidden rounded-3xl bg-ivory border border-beige-border min-h-[380px] p-4 sm:p-6 select-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <div className="pointer-events-none absolute bottom-3 right-4 z-20 hidden sm:inline-flex items-center gap-1.5 text-[11px] text-taupe bg-warm-white/90 border border-beige-border px-2.5 py-1 rounded-lg">
          <Move className="w-3 h-3" />
          Drag to pan
        </div>

        <div
          ref={canvasRef}
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'top center',
          }}
          className={`relative transition-transform duration-75 ${
            layout === 'vertical'
              ? 'space-y-9 py-2'
              : 'flex flex-row items-start gap-12 min-w-max py-2 px-4'
          }`}
        >
          {/* SVG Relationship Connector Layer */}
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 w-full h-full z-0 overflow-visible"
          >
            {lines.map((line) => (
              <path
                key={line.id}
                d={line.d}
                fill="none"
                stroke={
                  line.type === 'spouse'
                    ? '#C46838'
                    : line.type === 'sibling'
                      ? '#7D6857'
                      : line.type === 'cousin'
                        ? '#AE572B'
                        : '#5B3A29'
                }
                strokeOpacity={line.type === 'cousin' ? 0.7 : line.type === 'spouse' ? 0.85 : 0.45}
                strokeWidth={line.type === 'spouse' ? 2.2 : line.type === 'cousin' ? 1.8 : 1.75}
                strokeDasharray={
                  line.type === 'sibling'
                    ? '6 4'
                    : line.type === 'cousin'
                      ? '2 5'
                      : undefined
                }
                strokeLinecap="round"
              />
            ))}
          </svg>

          {groupedTiers.map((tier) => {
            const isCollapsed = Boolean(collapsed[tier.key]);
            return (
              <section
                key={tier.key}
                className={`relative z-10 ${layout === 'horizontal' ? 'min-w-[230px]' : ''}`}
              >
                <div
                  className={`flex items-center justify-between gap-3 mb-3 px-2 ${
                    layout === 'horizontal' ? 'border-b border-beige-border pb-2' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsed((prev) => ({ ...prev, [tier.key]: !prev[tier.key] }))
                    }
                    className="inline-flex items-center gap-2 text-left group cursor-pointer"
                  >
                    <span className="font-serif text-base sm:text-lg text-plum-ink group-hover:text-lavender transition-colors">
                      {tier.label}
                    </span>
                    <span className="text-xs text-taupe tabular-nums">({tier.members.length})</span>
                    {isCollapsed ? (
                      layout === 'horizontal' ? (
                        <ChevronRight className="w-4 h-4 text-taupe" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-taupe" />
                      )
                    ) : (
                      <ChevronUp className="w-4 h-4 text-taupe" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAddMember?.(tier.presetName)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-lavender hover:text-lavender-hover cursor-pointer shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>

                {!isCollapsed && (
                  <div
                    className={
                      layout === 'vertical'
                        ? 'flex flex-wrap justify-center gap-4 sm:gap-6'
                        : 'flex flex-col items-stretch gap-5 pt-2'
                    }
                  >
                    {tier.members.map((member) => {
                      const isSelected = selectedId === member.id;
                      const memCount =
                        typeof member.memoryCount === 'number' && member._fromApi
                          ? member.memoryCount
                          : memories.filter(
                              (m) => m.memberId === member.id || m.memberName === member.name
                            ).length;
                      const photoCount =
                        typeof member.photoCount === 'number' && member._fromApi
                          ? member.photoCount
                          : photos.filter(
                              (p) =>
                                p.memberId === member.id ||
                                p.memberName === member.name ||
                                (Array.isArray(p.people) && p.people.includes(member.name))
                            ).length;

                      return (
                        <button
                          key={member.id}
                          type="button"
                          ref={(el) => {
                            if (el) nodeRefs.current.set(member.id, el);
                            else nodeRefs.current.delete(member.id);
                          }}
                          onClick={() => onSelectMember?.(isSelected ? '' : member.id)}
                          className={`rounded-2xl bg-warm-white border p-4 w-[212px] sm:w-[228px] text-center transition-all cursor-pointer flex flex-col items-center gap-2.5 shadow-[0_3px_14px_-8px_rgba(43,31,22,0.14)] ${
                            isSelected
                              ? 'border-lavender ring-2 ring-lavender/50 -translate-y-0.5'
                              : 'border-beige-border hover:border-lavender-border hover:-translate-y-0.5'
                          }`}
                        >
                          {member.avatarUrl ? (
                            <img
                              src={member.avatarUrl}
                              alt={member.name}
                              referrerPolicy="no-referrer"
                              className="h-14 w-14 rounded-full object-cover border-2 border-lavender-soft bg-beige"
                            />
                          ) : (
                            <div
                              className="h-14 w-14 rounded-full flex items-center justify-center font-serif text-lg font-medium text-plum-ink border-2 border-warm-white shadow-xs"
                              style={{ backgroundColor: member.avatarBg || '#F6E5D7' }}
                            >
                              {member.initials}
                            </div>
                          )}

                          <div className="min-w-0 w-full">
                            <p className="font-serif text-base font-medium text-plum-ink truncate">
                              {member.name}
                            </p>
                            <p className="text-xs text-lavender font-medium truncate">
                              {member.relation}
                            </p>
                            <p className="text-[11px] text-taupe mt-0.5 tabular-nums truncate">
                              {formatLifespan(member) || member.city || member.location || member.role}
                            </p>
                          </div>

                          <div className="flex items-center gap-2.5 text-[11px] text-umber/80 pt-1.5 border-t border-beige-border w-full justify-center tabular-nums">
                            <span>
                              {memCount} {memCount === 1 ? 'story' : 'stories'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {photoCount} {photoCount === 1 ? 'photo' : 'photos'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default FamilyTree;
