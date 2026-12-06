import React from 'react';
import { Line, LineChart, ResponsiveContainer, YAxis } from 'recharts';

interface SparklineProps {
  data: number[];
  positive: boolean;
}

export const Sparkline: React.FC<SparklineProps> = ({ data, positive }) => {
  if (!data || data.length < 2) {
    return <div className="w-20 h-7 rounded bg-white/[0.03]" />;
  }

  const chartData = data.map((v, i) => ({ i, v }));
  const color = positive ? '#10B981' : '#F43F5E';

  return (
    <div className="w-24 h-8">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 3, right: 2, bottom: 3, left: 2 }}>
          <YAxis domain={['dataMin', 'dataMax']} hide />
          <Line
            type="monotone"
            dataKey="v"
            stroke={color}
            strokeWidth={1.8}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};
