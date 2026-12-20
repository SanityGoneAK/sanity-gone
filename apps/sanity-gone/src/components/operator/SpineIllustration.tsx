import { useEffect, useRef, useState } from "react";

import type { DynIllustUrls } from "~/utils/images.ts";
import type { spine as SpineNS } from "~/vendor/spine-ts/spine-webgl.js";

export type SpineStatus = "loading" | "ready" | "error";

/** Imperative handle for scrubbing; read each frame rather than pushed through React state. */
export interface SpineController {
	/** Position within the current animation, in seconds, or null before load. */
	getProgress(): { time: number; duration: number } | null;
	/** Jump to a time (seconds) within the current animation. */
	seek(time: number): void;
	/** While true the animation holds still (e.g. while a scrub handle is dragged). */
	setScrubbing(scrubbing: boolean): void;
}

/**
 * Zoom and pan applied on top of the fit-to-container framing. Pan is in CSS
 * pixels, like `transform: translate(panX, panY) scale(zoom)` about the centre.
 */
export interface SpineView {
	zoom: number;
	panX: number;
	panY: number;
}

/** Arknights dynamic illustrations loop "Idle"; other animations play once on demand. */
const IDLE_ANIMATION = "Idle";

interface SpineIllustrationProps {
	urls: DynIllustUrls;
	className?: string;
	/** A one-shot animation to play, e.g. "Interact"; afterwards it returns to idle. Bump `token` to replay. */
	playRequest?: { name: string; token: number } | null;
	/** Freezes the animation on its current frame. */
	paused?: boolean;
	/** Filled with a controller once the skeleton has loaded; cleared on unmount. */
	controllerRef?: React.MutableRefObject<SpineController | null>;
	/** Read every frame, so zoom/pan changes don't need a re-render. */
	viewRef?: React.MutableRefObject<SpineView>;
	onStatusChange?: (status: SpineStatus) => void;
	/** Called with the animation names, and the looping idle animation, once loaded. */
	onAnimationsLoaded?: (names: string[], idle: string | null) => void;
	/** Called whenever a new animation starts playing on the main track. */
	onAnimationStart?: (name: string) => void;
}

const fetchOk = async (url: string): Promise<Response> => {
	const res = await fetch(url);
	if (!res.ok) throw new Error(`${res.status} fetching ${url}`);
	return res;
};

const loadImage = (url: string): Promise<HTMLImageElement> =>
	new Promise((resolve, reject) => {
		const img = new Image();
		img.crossOrigin = "anonymous";
		img.onload = () => resolve(img);
		img.onerror = () => reject(new Error(`Couldn't load ${url}`));
		img.src = url;
	});

/** Most skeletons are binary .skel; a few are JSON (stored as .prefab). */
const loadSkeletonData = async (
	spine: typeof SpineNS,
	urls: DynIllustUrls,
	atlas: SpineNS.TextureAtlas
): Promise<SpineNS.SkeletonData> => {
	const loader = new spine.AtlasAttachmentLoader(atlas);
	try {
		const buf = await (await fetchOk(urls.skel)).arrayBuffer();
		return new spine.SkeletonBinary(loader).readSkeletonData(
			new Uint8Array(buf)
		);
	} catch (skelError) {
		try {
			const json = await (await fetchOk(urls.json)).text();
			return new spine.SkeletonJson(loader).readSkeletonData(json);
		} catch {
			throw skelError;
		}
	}
};

/**
 * Renders an Arknights Spine 3.8 dynamic illustration to a transparent WebGL canvas,
 * scaled to fit its container. The runtime is loaded lazily on mount.
 */
const SpineIllustration: React.FC<SpineIllustrationProps> = ({
	urls,
	className,
	playRequest,
	paused = false,
	controllerRef,
	viewRef,
	onStatusChange,
	onAnimationsLoaded,
	onAnimationStart,
}) => {
	const containerRef = useRef<HTMLDivElement>(null);
	const stateRef = useRef<SpineNS.AnimationState | null>(null);
	const pausedRef = useRef(paused);
	pausedRef.current = paused;
	const scrubbingRef = useRef(false);
	const controllerRefRef = useRef(controllerRef);
	controllerRefRef.current = controllerRef;
	const viewRefRef = useRef(viewRef);
	viewRefRef.current = viewRef;
	const idleRef = useRef<string | null>(null);
	const [status, setStatus] = useState<SpineStatus>("loading");

	// Keep callbacks in refs so the loading effect only depends on the URLs.
	const callbacksRef = useRef({
		onStatusChange,
		onAnimationsLoaded,
		onAnimationStart,
	});
	callbacksRef.current = { onStatusChange, onAnimationsLoaded, onAnimationStart };

	useEffect(() => {
		callbacksRef.current.onStatusChange?.(status);
	}, [status]);

	useEffect(() => {
		const container = containerRef.current;
		if (!container) return;
		// A fresh canvas per run: cleanup discards the WebGL context, and a canvas
		// whose context was lost can't get a new one (matters when React re-runs
		// effects, e.g. fast refresh or StrictMode).
		const canvas = document.createElement("canvas");
		canvas.className = "block h-full w-full";
		container.appendChild(canvas);

		let disposed = false;
		let frame = 0;
		let cleanupGl: (() => void) | null = null;
		setStatus("loading");

		(async () => {
			const [{ spine }, atlasText] = await Promise.all([
				import("~/vendor/spine-ts/spine-webgl.js"),
				fetchOk(urls.atlas).then((r) => r.text()),
			]);
			// Page names are the lines ending in an image extension.
			const pageNames = [
				...new Set(atlasText.replace(/\r/g, "").match(/^\S.*\.png$/gm) ?? []),
			];
			const images = await Promise.all(
				pageNames.map((name) => loadImage(urls.texture(name)))
			);
			if (disposed) return;

			// The exported textures are straight (non-premultiplied) alpha. Drawing them
			// as-is lets bilinear filtering pull in the black of neighbouring transparent
			// texels, which shows up as dark outlines and grey blotches wherever
			// semi-transparent pieces overlap (e.g. cross-faded mouth shapes). So
			// premultiply on upload, render in premultiplied mode, and tell the browser
			// the canvas holds premultiplied colour.
			const context = new spine.webgl.ManagedWebGLRenderingContext(canvas, {
				alpha: true,
				premultipliedAlpha: true,
			});
			const premultiplyOnUpload = {
				restore: () =>
					context.gl.pixelStorei(
						context.gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,
						true
					),
			};
			premultiplyOnUpload.restore();
			// Registered before the textures so it re-applies first after a context loss.
			context.addRestorable(premultiplyOnUpload);
			const renderer = new spine.webgl.SceneRenderer(canvas, context, true);
			const textures = new Map(
				pageNames.map((name, i) => [
					name,
					new spine.webgl.GLTexture(context, images[i]),
				])
			);
			const atlas = new spine.TextureAtlas(atlasText, (page) => {
				const texture = textures.get(page.trim());
				if (!texture) throw new Error(`Atlas page ${page} wasn't loaded`);
				return texture;
			});

			cleanupGl = () => {
				renderer.dispose();
				atlas.dispose();
				context.gl.getExtension("WEBGL_lose_context")?.loseContext();
			};

			const skeletonData = await loadSkeletonData(spine, urls, atlas);
			if (disposed) return;

			const skeleton = new spine.Skeleton(skeletonData);
			const stateData = new spine.AnimationStateData(skeletonData);
			stateData.defaultMix = 0.25;
			const state = new spine.AnimationState(stateData);
			state.addListener({
				start: (entry) =>
					callbacksRef.current.onAnimationStart?.(entry.animation.name),
			});

			const names = skeletonData.animations.map((a) => a.name);
			const idle = names.includes(IDLE_ANIMATION) ? IDLE_ANIMATION : names[0];
			idleRef.current = idle ?? null;
			if (idle) state.setAnimation(0, idle, true);
			stateRef.current = state;

			// Frame the illustration using its bounds in the first idle frame.
			state.apply(skeleton);
			skeleton.updateWorldTransform();
			const offset = new spine.Vector2();
			const size = new spine.Vector2();
			skeleton.getBounds(offset, size, []);

			const gl = context.gl;
			let last = performance.now();

			const render = (now: number) => {
				frame = requestAnimationFrame(render);
				const delta = Math.min((now - last) / 1000, 0.1);
				last = now;

				const dpr = window.devicePixelRatio || 1;
				const width = Math.round(canvas.clientWidth * dpr);
				const height = Math.round(canvas.clientHeight * dpr);
				if (width === 0 || height === 0) return;
				if (canvas.width !== width || canvas.height !== height) {
					canvas.width = width;
					canvas.height = height;
				}

				if (!pausedRef.current && !scrubbingRef.current) state.update(delta);
				state.apply(skeleton);
				skeleton.updateWorldTransform();

				// "contain"-fit the bounds into the canvas, then apply zoom/pan.
				// World units per device pixel; world y points up, screen y down.
				const view = viewRefRef.current?.current;
				const zoom = view?.zoom ?? 1;
				const scale = Math.max(size.x / width, size.y / height) / zoom;
				const camera = renderer.camera;
				camera.position.x =
					offset.x + size.x / 2 - (view?.panX ?? 0) * dpr * scale;
				camera.position.y =
					offset.y + size.y / 2 + (view?.panY ?? 0) * dpr * scale;
				camera.viewportWidth = width * scale;
				camera.viewportHeight = height * scale;
				camera.update();

				gl.viewport(0, 0, width, height);
				gl.clearColor(0, 0, 0, 0);
				gl.clear(gl.COLOR_BUFFER_BIT);
				renderer.begin();
				renderer.drawSkeleton(skeleton, true);
				renderer.end();
			};
			frame = requestAnimationFrame(render);

			if (controllerRefRef.current) {
				controllerRefRef.current.current = {
					getProgress: () => {
						const entry = state.getCurrent(0);
						if (!entry) return null;
						return {
							time: entry.getAnimationTime(),
							duration: entry.animation.duration,
						};
					},
					seek: (time) => {
						const entry = state.getCurrent(0);
						if (!entry) return;
						// Drop any in-progress crossfade so the pose matches the slider exactly.
						entry.mixingFrom = null;
						entry.trackTime = Math.max(
							0,
							Math.min(time, entry.animation.duration)
						);
					},
					setScrubbing: (scrubbing) => {
						scrubbingRef.current = scrubbing;
					},
				};
			}

			callbacksRef.current.onAnimationsLoaded?.(names, idle ?? null);
			setStatus("ready");
		})().catch((e) => {
			if (disposed) return;
			console.error("Failed to load dynamic illustration", e);
			setStatus("error");
		});

		return () => {
			disposed = true;
			cancelAnimationFrame(frame);
			stateRef.current = null;
			scrubbingRef.current = false;
			if (controllerRefRef.current) controllerRefRef.current.current = null;
			cleanupGl?.();
			canvas.remove();
		};
	}, [urls]);

	// Play a one-shot animation, then return to idle (like tapping the art in-game).
	useEffect(() => {
		const state = stateRef.current;
		const idle = idleRef.current;
		if (!state || !playRequest || status !== "ready") return;
		const loop = playRequest.name === idle;
		const entry = state.setAnimation(0, playRequest.name, loop);
		// A paused player never advances the crossfade, so it would keep showing
		// the previous animation; switch instantly instead.
		if (pausedRef.current) {
			entry.mixDuration = 0;
			entry.mixingFrom = null;
		}
		if (!loop && idle) state.addAnimation(0, idle, true, 0);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [playRequest?.name, playRequest?.token]);

	return <div ref={containerRef} className={className} />;
};

export default SpineIllustration;
