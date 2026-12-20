/**
 * Minimal hand-written types for the parts of the vendored Spine 3.8 runtime
 * that Sanity;Gone uses. Extend as needed.
 */
export declare namespace spine {
	class Vector2 {
		constructor(x?: number, y?: number);
		x: number;
		y: number;
	}

	class TextureAtlas {
		constructor(atlasText: string, textureLoader: (path: string) => unknown);
		dispose(): void;
	}

	class AtlasAttachmentLoader {
		constructor(atlas: TextureAtlas);
	}

	class Animation {
		name: string;
		duration: number;
	}

	class SkeletonData {
		animations: Animation[];
		findAnimation(name: string): Animation | null;
	}

	class SkeletonBinary {
		constructor(attachmentLoader: AtlasAttachmentLoader);
		scale: number;
		readSkeletonData(binary: Uint8Array): SkeletonData;
	}

	class SkeletonJson {
		constructor(attachmentLoader: AtlasAttachmentLoader);
		scale: number;
		readSkeletonData(json: string | object): SkeletonData;
	}

	class Skeleton {
		constructor(data: SkeletonData);
		data: SkeletonData;
		setToSetupPose(): void;
		updateWorldTransform(): void;
		getBounds(offset: Vector2, size: Vector2, temp?: number[]): void;
	}

	class AnimationStateData {
		constructor(skeletonData: SkeletonData);
		defaultMix: number;
	}

	class TrackEntry {
		animation: Animation;
		loop: boolean;
		trackTime: number;
		mixingFrom: TrackEntry | null;
		mixDuration: number;
		getAnimationTime(): number;
	}

	class AnimationState {
		constructor(data: AnimationStateData);
		update(delta: number): void;
		apply(skeleton: Skeleton): boolean;
		setAnimation(
			trackIndex: number,
			animationName: string,
			loop: boolean
		): TrackEntry;
		addAnimation(
			trackIndex: number,
			animationName: string,
			loop: boolean,
			delay: number
		): TrackEntry;
		getCurrent(trackIndex: number): TrackEntry | null;
		addListener(listener: AnimationStateListener): void;
	}

	interface AnimationStateListener {
		start?(entry: TrackEntry): void;
		interrupt?(entry: TrackEntry): void;
		end?(entry: TrackEntry): void;
		complete?(entry: TrackEntry): void;
	}

	namespace webgl {
		class ManagedWebGLRenderingContext {
			constructor(
				canvas: HTMLCanvasElement,
				contextConfig?: WebGLContextAttributes
			);
			gl: WebGLRenderingContext;
			addRestorable(restorable: { restore(): void }): void;
		}

		class GLTexture {
			constructor(
				context: ManagedWebGLRenderingContext,
				image: HTMLImageElement | ImageBitmap,
				useMipMaps?: boolean
			);
			dispose(): void;
		}

		class OrthoCamera {
			position: { x: number; y: number; z: number };
			viewportWidth: number;
			viewportHeight: number;
			zoom: number;
			update(): void;
		}

		class SceneRenderer {
			constructor(
				canvas: HTMLCanvasElement,
				context: ManagedWebGLRenderingContext,
				twoColorTint?: boolean
			);
			camera: OrthoCamera;
			begin(): void;
			drawSkeleton(skeleton: Skeleton, premultipliedAlpha?: boolean): void;
			end(): void;
			dispose(): void;
		}
	}
}
