import React from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';

const CategoryDonut = ({ categoryTotals = {} }) => {
  const entries = Object.entries(categoryTotals);
  
  const data = entries.map(([key, value]) => ({
    name: key.charAt(0).toUpperCase() + key.slice(1),
    value: value || 0
  }));

  // Colors: dynamically loop through a predefined palette
  const COLORS = ['#2E7D32', '#8D6E63', '#F9A825', '#1565C0', '#6A1B9A'];

  // If no data, show a placeholder
  if (entries.length === 0 || data.every(d => d.value === 0)) {
    return (
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex flex-col items-center justify-center h-[300px]">
        <p className="text-gray-400">No activity logged this week.</p>
      </div>
    );
  }

  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 h-[300px] flex flex-col">
      <h3 className="text-lg font-semibold text-brand-text mb-2">Category Breakdown</h3>
      <div className="flex-1 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={60}
              outerRadius={80}
              paddingAngle={5}
              dataKey="value"
            >
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip 
              formatter={(value) => [`${value.toFixed(1)} kg`, 'CO₂e']}
              contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
            />
            <Legend verticalAlign="bottom" height={36} iconType="circle" />
          </PieChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default CategoryDonut;
