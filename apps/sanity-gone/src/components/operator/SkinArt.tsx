import { useLayoutEffect, useMemo, useRef, useState } from "react";

import { Slider } from "@base-ui/react/slider";
import {
	IconPlayerPauseFilled,
	IconPlayerPlayFilled,
	IconZoomIn,
} from "@tabler/icons-react";

import SpineIllustration, {
	type SpineController,
	type SpineStatus,
	type SpineView,
} from "~/components/operator/SpineIllustration.tsx";
import SpineScrubber from "~/components/operator/SpineScrubber.tsx";
import PillButtonGroup from "~/components/ui/ButtonGroup.tsx";
import Checkbox from "~/components/ui/Checkbox.tsx";
import { operatorDynIllust, operatorSplash } from "~/utils/images.ts";
import { cx } from "~/utils/styles.ts";

import type * as OutputTypes from "~/types/output-types.ts";

const MAX_ZOOM = 3;

/** Keep the art covering the frame: at zoom z it can move (z - 1) / 2 of the frame each way. */
const clampView = (view: SpineView, frame: DOMRect | undefined): SpineView => {
	if (!frame || view.zoom <= 1) return { zoom: 1, panX: 0, panY: 0 };
	const maxX = ((view.zoom - 1) * frame.width) / 2;
	const maxY = ((view.zoom - 1) * frame.height) / 2;
	return {
		zoom: view.zoom,
		panX: Math.max(-maxX, Math.min(maxX, view.panX)),
		panY: Math.max(-maxY, Math.min(maxY, view.panY)),
	};
};

interface SkinArtProps {
	charId: string;
	skin: OutputTypes.Skin;
	/** Whether dynamic (Spine) illustrations are shown; shared across skins. */
	live2d: boolean;
	onLive2dChange: (live2d: boolean) => void;
}

/** Static splash art, replaced by the Spine dynamic illustration when available and enabled. */
const SkinArt: React.FC<SkinArtProps> = ({
	charId,
	skin,
	live2d,
	onLive2dChange,
}) => {
	const dynUrls = useMemo(
		() =>
			skin.dynIllustId
				? operatorDynIllust(skin.skinId, skin.dynIllustId)
				: null,
		[skin.skinId, skin.dynIllustId]
	);
	const [status, setStatus] = useState<SpineStatus>("loading");
	const [animations, setAnimations] = useState<string[]>([]);
	const [currentAnimation, setCurrentAnimation] = useState<string | null>(
		null
	);
	const [paused, setPaused] = useState(false);
	const controllerRef = useRef<SpineController | null>(null);
	const [playRequest, setPlayRequest] = useState<{
		name: string;
		token: number;
	} | null>(null);

	// Overlays on the art (thumbnails, controls, label, zoom) round only the panel
	// corner they sit in and the corner facing the art, so zoomed-in art never
	// shows through a curve along an edge; the frame below is rounded to match.
	// Zoom/pan, shared by the static image (CSS transform) and the Live2D
	// canvas (camera, so it stays sharp). Resets when switching skins.
	const frameRef = useRef<HTMLDivElement>(null);
	const [view, setView] = useState<SpineView>({ zoom: 1, panX: 0, panY: 0 });
	const viewRef = useRef(view);
	viewRef.current = view;
	const dragRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(
		null
	);

	// Centre the zoom control on the artist line of the label in the bottom-left
	// (CharacterSplash). That line's height varies: skins with a price badge have
	// a taller name row, which pushes it down. So measure it rather than guess.
	const zoomBoxRef = useRef<HTMLDivElement>(null);
	const [zoomBottom, setZoomBottom] = useState(0);
	useLayoutEffect(() => {
		const panel = frameRef.current?.parentElement;
		const box = zoomBoxRef.current;
		if (!panel || !box) return;
		const update = () => {
			// Measure the artist link's text, not the line's flex box: the text sits a
			// couple of pixels lower than the box's centre.
			const line =
				panel.querySelector("[data-artist-line] a") ??
				panel.querySelector("[data-artist-line]");
			if (!line) return setZoomBottom(0);
			const lineRect = line.getBoundingClientRect();
			const centre = panel.getBoundingClientRect().bottom - (lineRect.top + lineRect.bottom) / 2;
			setZoomBottom(Math.max(0, Math.round(centre - box.offsetHeight / 2)));
		};
		update();
		const observer = new ResizeObserver(update);
		observer.observe(panel);
		observer.observe(box);
		void document.fonts?.ready.then(update);
		return () => observer.disconnect();
	}, [skin.skinId]);

	const setZoom = (zoom: number) =>
		setView((prev) =>
			clampView(
				// Scale the pan with the zoom so the point at the centre stays put.
				{
					zoom,
					panX: (prev.panX * zoom) / prev.zoom,
					panY: (prev.panY * zoom) / prev.zoom,
				},
				frameRef.current?.getBoundingClientRect()
			)
		);

	const showSpine = dynUrls != null && live2d;
	const spineVisible = showSpine && status === "ready";
	const zoomed = view.zoom > 1;

	return (
		<>
			<div
				ref={frameRef}
				className={cx(
					"relative flex h-full w-full items-center overflow-hidden rounded",
					// Only capture touch drags when zoomed, so the page still scrolls normally.
					zoomed && "cursor-grab touch-none active:cursor-grabbing"
				)}
				onPointerDown={(e) => {
					if (!zoomed || e.button !== 0) return;
					e.currentTarget.setPointerCapture(e.pointerId);
					dragRef.current = {
						x: e.clientX,
						y: e.clientY,
						panX: view.panX,
						panY: view.panY,
					};
				}}
				onPointerMove={(e) => {
					const drag = dragRef.current;
					if (!drag) return;
					setView((prev) =>
						clampView(
							{
								zoom: prev.zoom,
								panX: drag.panX + e.clientX - drag.x,
								panY: drag.panY + e.clientY - drag.y,
							},
							frameRef.current?.getBoundingClientRect()
						)
					);
				}}
				onPointerUp={() => (dragRef.current = null)}
				onPointerCancel={() => (dragRef.current = null)}
			>
				<img
					className={cx(
						"pointer-events-none mx-auto my-0 h-full w-[clamp(0px,auto,85vw)] select-none object-contain transition-opacity duration-300 md:w-[clamp(0px,100%,60rem)]",
						spineVisible && "opacity-0"
					)}
					style={{
						transform: `translate(${view.panX}px, ${view.panY}px) scale(${view.zoom})`,
					}}
					draggable={false}
					src={operatorSplash(charId, skin.portraitId, skin.type)}
					alt={skin.name}
				/>
				{showSpine && (
				<SpineIllustration
					urls={dynUrls}
					className={cx(
						"absolute inset-0 h-full w-full transition-opacity duration-300",
						spineVisible ? "opacity-100" : "opacity-0"
					)}
					playRequest={playRequest}
					paused={paused}
					controllerRef={controllerRef}
					viewRef={viewRef}
					onStatusChange={setStatus}
					onAnimationsLoaded={(names, idle) => {
						setAnimations(names);
						setCurrentAnimation(idle);
					}}
					onAnimationStart={setCurrentAnimation}
				/>
				)}
			</div>
			<div
				ref={zoomBoxRef}
				style={{ bottom: zoomBottom }}
				className="absolute right-0 z-10 inline-flex h-[34px] items-center gap-1.5 rounded-br rounded-tl bg-neutral-700/[0.6] px-2 sm:gap-2 sm:px-3"
			>
				<IconZoomIn className="mr-1 size-3.5 shrink-0 text-neutral-200 sm:size-4" aria-hidden />
				<Slider.Root
					aria-label="Zoom"
					className="w-16 sm:w-28"
					value={view.zoom}
					min={1}
					max={MAX_ZOOM}
					step={0.05}
					onValueChange={(value) => setZoom(value as number)}
				>
					<Slider.Control className="flex h-6 w-full cursor-pointer touch-none select-none items-center">
						<Slider.Track className="relative h-1 w-full rounded-sm bg-neutral-500">
							<Slider.Indicator className="absolute h-1 rounded-sm bg-gradient-to-r from-blue to-blue-light" />
							<Slider.Thumb className="h-2 w-4 rounded-xl bg-neutral-200 hover:outline hover:outline-8 hover:outline-neutral-50/[0.05] has-[:focus-visible]:outline has-[:focus-visible]:outline-4 has-[:focus-visible]:outline-blue" />
						</Slider.Track>
					</Slider.Control>
				</Slider.Root>
				<button
					type="button"
					onClick={() => setView({ zoom: 1, panX: 0, panY: 0 })}
					title="Reset zoom"
					className="w-8 text-right text-xs tabular-nums text-neutral-200 hover:text-blue-light sm:w-9 sm:text-sm"
				>
					{view.zoom.toFixed(1)}×
				</button>
			</div>
			{dynUrls && (
				<div className="absolute right-0 top-0 z-10 flex min-h-12 max-w-[calc(100%-4.5rem)] flex-wrap items-center justify-end gap-x-3 gap-y-1 rounded-bl rounded-tr bg-neutral-700/[0.6] px-3 py-2">
					{spineVisible &&
						currentAnimation &&
						animations.length > 1 && (
							<div className="[&_button]:lowercase">
								<PillButtonGroup
									size="sm"
									labels={animations}
									value={currentAnimation}
									onChange={(name) => {
										setPlayRequest((prev) => ({
											name,
											token: (prev?.token ?? 0) + 1,
										}));
									}}
								/>
							</div>
						)}
					{spineVisible && (
						<button
							type="button"
							onClick={() => setPaused((p) => !p)}
							aria-label={paused ? "Play animation" : "Pause animation"}
							title={paused ? "Play" : "Pause"}
							className={cx(
								"inline-flex size-7 items-center justify-center rounded border border-neutral-500 text-neutral-200 transition-[background-color,color] duration-200",
								"hover:bg-blue-light/10 hover:text-blue-light",
								"outline-none [html[data-focus-source=key]_&:focus-visible]:outline-blue-light"
							)}
						>
							{paused ? (
								<IconPlayerPlayFilled size={14} />
							) : (
								<IconPlayerPauseFilled size={14} />
							)}
						</button>
					)}
					{spineVisible && <SpineScrubber controllerRef={controllerRef} />}
					<label
						className="flex cursor-pointer items-center gap-2 text-neutral-200"
						title={
							showSpine && status === "error"
								? "This Live2D illustration couldn't be loaded"
								: undefined
						}
					>
						<Checkbox
							variant="info"
							checked={live2d}
							onCheckedChange={(checked) => {
								setStatus("loading");
								onLive2dChange(checked === true);
							}}
						/>
						Live2D
						{showSpine && status === "loading" && (
							<span className="text-sm text-neutral-300">
								(loading…)
							</span>
						)}
						{showSpine && status === "error" && (
							<span className="text-sm text-neutral-300">
								(unavailable)
							</span>
						)}
					</label>
				</div>
			)}
		</>
	);
};

export default SkinArt;
