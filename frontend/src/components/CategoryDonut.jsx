import React from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';

const COLORS = ['#2E7D32', '#8D6E63', '#F9A825', '#1565C0', '#6A1B9A'];

const CategoryDonut = ({ categoryTotals = {} }) => {
  const entries = Object.entries(categoryTotals);
  
  const data = entries.map(([key, value]) => ({
    name: key.charAt(0).toUpperCase() + key.slice(1),
    value: value || 0
  }));

  // If no data, show a placeholder
  if (entries.length === 0 || data.every(d => d.value === 0)) {
    return (
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex flex-col items-center justify-center h-[300px]" role="status">
        <p className="text-gray-400">No activity logged this week.</p>
      </div>
    );
  }

  const totalValue = data.reduce((sum, d) => sum + d.value, 0);

  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 h-[300px] flex flex-col" aria-label="Category breakdown chart">
      <h3 className="text-lg font-semibold text-brand-text mb-2">Category Breakdown</h3>

      {/* Visually hidden data table for screen readers (WCAG 1.1.1) */}
      <table className="sr-only">
        <caption>Carbon footprint by category</caption>
        <thead>
          <tr>
            <th scope="col">Category</th>
            <th scope="col">CO₂e (kg)</th>
            <th scope="col">Percentage</th>
          </tr>
        </thead>
        <tbody>
          {data.map(d => (
            <tr key={d.name}>
              <td>{d.name}</td>
              <td>{d.value.toFixed(1)}</td>
              <td>{totalValue > 0 ? ((d.value / totalValue) * 100).toFixed(0) : 0}%</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex-1 w-full" aria-hidden="true">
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
