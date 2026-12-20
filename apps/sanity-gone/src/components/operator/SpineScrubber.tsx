import { useEffect, useRef, useState } from "react";

import { Slider } from "@base-ui/react/slider";

import type { SpineController } from "~/components/operator/SpineIllustration.tsx";
import { cx } from "~/utils/styles.ts";

interface SpineScrubberProps {
	controllerRef: React.MutableRefObject<SpineController | null>;
	className?: string;
}

/** Media-player-style track showing, and seeking within, the current animation. */
const SpineScrubber: React.FC<SpineScrubberProps> = ({
	controllerRef,
	className,
}) => {
	const [progress, setProgress] = useState({ time: 0, duration: 1 });
	const draggingRef = useRef(false);

	// Follow playback. Only this component re-renders each frame.
	useEffect(() => {
		let frame = 0;
		const tick = () => {
			frame = requestAnimationFrame(tick);
			if (draggingRef.current) return;
			const p = controllerRef.current?.getProgress();
			if (!p || p.duration <= 0) return;
			setProgress((prev) =>
				Math.abs(prev.time - p.time) < 1 / 120 &&
				prev.duration === p.duration
					? prev
					: p
			);
		};
		frame = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(frame);
	}, [controllerRef]);

	const endScrub = () => {
		draggingRef.current = false;
		controllerRef.current?.setScrubbing(false);
	};

	return (
		<Slider.Root
			aria-label="Animation position"
			className={cx("w-24 sm:w-32", className)}
			value={progress.time}
			min={0}
			max={progress.duration}
			step={0.001}
			onValueChange={(value) => {
				const time = value as number;
				draggingRef.current = true;
				controllerRef.current?.setScrubbing(true);
				controllerRef.current?.seek(time);
				setProgress((prev) => ({ ...prev, time }));
			}}
			onValueCommitted={endScrub}
		>
			<Slider.Control className="flex h-7 w-full cursor-pointer touch-none select-none items-center">
				<Slider.Track className="relative h-1 w-full rounded-sm bg-neutral-500">
					<Slider.Indicator className="absolute h-1 rounded-sm bg-gradient-to-r from-blue to-blue-light" />
					<Slider.Thumb
						onPointerUp={endScrub}
						className={cx(
							"h-2 w-4 rounded-xl bg-neutral-200 hover:outline hover:outline-8 hover:outline-neutral-50/[0.05]",
							"has-[:focus-visible]:outline has-[:focus-visible]:outline-4 has-[:focus-visible]:outline-blue"
						)}
					/>
				</Slider.Track>
			</Slider.Control>
		</Slider.Root>
	);
};

export default SpineScrubber;
