import React from 'react';
import { TreePine } from 'lucide-react';

const TreeGrid = ({ records = [] }) => {
  // Only show settled weeks in the forest
  const settledRecords = records.filter(r => r.status !== 'in_progress').reverse(); // oldest first for chronological growth

  return (
    <div
      className="bg-[#e8f5e9] p-8 rounded-3xl min-h-[300px] border-4 border-white shadow-inner relative overflow-hidden"
      aria-label="Virtual forest visualization"
    >
      <div className="absolute top-0 left-0 w-full h-full opacity-50 pointer-events-none" aria-hidden="true"
           style={{ backgroundImage: 'radial-gradient(circle at 50% -20%, #ffffff 0%, transparent 60%)' }}></div>
      
      <div className="relative z-10 flex flex-col items-center">
        <h2 className="text-2xl font-bold text-brand-green mb-6 text-center">Your Forest</h2>
        
        {settledRecords.length === 0 ? (
          <div className="text-center py-12" role="status" aria-live="polite">
            <div className="w-16 h-16 rounded-full bg-white/50 flex items-center justify-center mx-auto mb-4" aria-hidden="true">
              <TreePine className="text-brand-green/30 w-8 h-8" />
            </div>
            <p className="text-brand-green/70 font-medium">No history yet.</p>
            <p className="text-sm text-brand-green/60 mt-1">Stay under budget this week to earn your first tree!</p>
          </div>
        ) : (
          <div className="flex flex-wrap justify-center gap-4 max-w-2xl mx-auto" role="list" aria-label="Forest trees representing weekly results">
            {settledRecords.map((record, index) => {
              const weekName = record.week_label || record.week_period;
              const isPositive = record.status === 'positive';
              const treeLabel = isPositive
                ? `Tree earned for ${weekName}`
                : `Debt stump for ${weekName}`;

              return (
                <div 
                  key={record._id}
                  role="listitem"
                  className="transform hover:scale-110 transition-transform duration-300 origin-bottom animate-fade-in-up"
                  style={{ animationDelay: `${index * 100}ms` }}
                >
                  {isPositive ? (
                    <svg width="48" height="64" viewBox="0 0 48 64" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label={treeLabel}>
                      <title>{treeLabel}</title>
                      {/* Trunk */}
                      <path d="M22 60H26L25 30H23L22 60Z" fill="#8D6E63"/>
                      {/* Base/Roots shadow */}
                      <ellipse cx="24" cy="62" rx="12" ry="2" fill="rgba(46, 125, 50, 0.2)"/>
                      {/* Leaves tiers (bottom to top) */}
                      <path d="M4 42C4 42 16 32 24 32C32 32 44 42 44 42L24 16L4 42Z" fill="#2E7D32"/>
                      <path d="M8 32C8 32 18 24 24 24C30 24 40 32 40 32L24 8L8 32Z" fill="#388E3C"/>
                      <path d="M12 22C12 22 20 16 24 16C28 16 36 22 36 22L24 2L12 22Z" fill="#43A047"/>
                    </svg>
                  ) : (
                    <svg width="48" height="64" viewBox="0 0 48 64" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label={treeLabel}>
                      <title>{treeLabel}</title>
                      {/* Dead Stump */}
                      <path d="M18 60H30L28 45H20L18 60Z" fill="#5D4037"/>
                      <path d="M20 45 L16 38 L22 45 Z" fill="#4E342E"/>
                      <path d="M28 45 L32 40 L26 45 Z" fill="#4E342E"/>
                      {/* Base/Roots shadow */}
                      <ellipse cx="24" cy="62" rx="12" ry="2" fill="rgba(0, 0, 0, 0.1)"/>
                    </svg>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default TreeGrid;
