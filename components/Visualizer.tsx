import React, { useEffect, useRef } from 'react';
import { AudioVisualizerProps } from '../types';

const Visualizer: React.FC<AudioVisualizerProps> = ({ isActive, analyser }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>(0);

  useEffect(() => {
    if (!isActive || !analyser || !canvasRef.current) {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
      return;
    }

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Analyser setup
    analyser.fftSize = 256;
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const draw = () => {
      animationRef.current = requestAnimationFrame(draw);

      analyser.getByteFrequencyData(dataArray);

      // Clear canvas
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      // Config
      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;
      const radius = 60;
      
      // Calculate average volume for pulsing effect
      let sum = 0;
      for(let i=0; i<bufferLength; i++) {
        sum += dataArray[i];
      }
      const average = sum / bufferLength;
      const pulse = 1 + (average / 256) * 0.5;

      // Draw Main Circle
      ctx.beginPath();
      ctx.arc(centerX, centerY, radius * pulse, 0, 2 * Math.PI);
      const gradient = ctx.createRadialGradient(centerX, centerY, radius * 0.5, centerX, centerY, radius * 1.5 * pulse);
      gradient.addColorStop(0, '#6366f1'); // Indigo 500
      gradient.addColorStop(1, '#a855f7'); // Purple 500
      ctx.fillStyle = gradient;
      ctx.fill();

      // Draw Particles/Waves around
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.4)'; // Purple low opacity
      ctx.lineWidth = 2;
      
      for (let i = 0; i < bufferLength; i++) {
        // Only use lower frequencies for a cleaner look
        if (i > 40) break; 
        
        const value = dataArray[i];
        const angle = (i / 40) * Math.PI * 2;
        const dist = radius * pulse + (value / 256) * 60;
        
        const x = centerX + Math.cos(angle) * dist;
        const y = centerY + Math.sin(angle) * dist;
        
        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.closePath();
      ctx.stroke();
    };

    draw();

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [isActive, analyser]);

  return (
    <div className="relative flex items-center justify-center w-full h-64">
      <canvas 
        ref={canvasRef} 
        width={400} 
        height={300} 
        className="w-full h-full object-contain"
      />
      {!isActive && (
        <div className="absolute text-slate-400 text-sm font-medium">
          Ready to start
        </div>
      )}
    </div>
  );
};

export default Visualizer;