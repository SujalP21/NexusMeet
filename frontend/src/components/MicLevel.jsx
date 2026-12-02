import { useEffect, useRef } from "react";

export default function MicLevel({ stream, enabled }) {
    const meter = useRef(null);
    useEffect(() => {
        const element = meter.current;
        element.value = 0;
        const Context = window.AudioContext || window.webkitAudioContext;
        if (!enabled || !stream || !Context) return;
        const context = new Context();
        const source = context.createMediaStreamSource(stream);
        const analyser = context.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const samples = new Uint8Array(analyser.fftSize);
        const timer = setInterval(() => {
            analyser.getByteTimeDomainData(samples);
            element.value = Math.max(...samples.map(value => Math.abs(value - 128))) / 128;
        }, 100);
        return () => {
            clearInterval(timer);
            source.disconnect();
            context.close().catch(() => {});
        };
    }, [stream, enabled]);
    return <label>Microphone level <meter ref={meter} min="0" max="1" /></label>;
}
