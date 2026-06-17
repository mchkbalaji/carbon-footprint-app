import React from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import CategoryDonut from './CategoryDonut';

const WrappedCard = ({ card, isActive, onNext, onPrev, onClose, isLast, isFirst }) => {
  if (!isActive) return null;

  // Determine background class based on theme
  let bgClass = 'bg-brand-bg';
  let textClass = 'text-brand-text';
  
  if (card.background_theme === 'green') {
    bgClass = 'bg-[#2E7D32]';
    textClass = 'text-white';
  } else if (card.background_theme === 'red') {
    bgClass = 'bg-[#D84315]';
    textClass = 'text-white';
  } else if (card.background_theme === 'amber') {
    bgClass = 'bg-[#F9A825]';
    textClass = 'text-white';
  }

  const renderVisualData = () => {
    switch (card.card_type) {
      case 'summary':
        return (
          <div className="flex flex-col items-center justify-center my-8">
            <div className="relative w-48 h-48 rounded-full border-8 border-white/20 flex flex-col items-center justify-center" aria-label={`${card.visual_data.spent?.toFixed(0)} kilograms CO2 equivalent spent, ${card.visual_data.percentage_used?.toFixed(0)} percent of budget`}>
              <span className="text-4xl font-bold">{card.visual_data.spent?.toFixed(0)}</span>
              <span className="text-sm opacity-80 uppercase tracking-widest mt-1">kg CO₂e</span>
              <div className="absolute -bottom-4 bg-white text-gray-900 px-4 py-1 rounded-full text-sm font-bold shadow-lg">
                {card.visual_data.percentage_used?.toFixed(0)}% of Budget
              </div>
            </div>
          </div>
        );
      
      case 'breakdown':
        return (
          <div className="my-6">
             <CategoryDonut 
                categoryTotals={card.visual_data.category_totals}
             />
          </div>
        );
      
      case 'comparison':
        return (
          <div className="my-8 flex flex-col gap-6">
            {card.visual_data.comparisons?.map((comp, i) => (
              <div key={i} className="bg-white/10 backdrop-blur-md p-6 rounded-2xl border border-white/20" aria-label={`${comp.count} ${comp.label}s — ${comp.text}`}>
                <p className="text-2xl font-bold mb-2">{comp.count}</p>
                <p className="text-lg opacity-90">{comp.label}s</p>
                <p className="text-sm opacity-75 mt-2 italic">{comp.text}</p>
              </div>
            ))}
          </div>
        );
        
      case 'result':
        return (
          <div className="my-8 flex flex-col items-center">
            <div className="text-6xl mb-6" aria-hidden="true">
              {card.visual_data.status === 'positive' ? '🌳' : '⚠️'}
            </div>
            <div className="flex gap-8 text-center">
              <div aria-label={`Ending balance: ${Math.abs(card.visual_data.ending_balance).toFixed(1)} kilograms`}>
                <p className="text-sm opacity-80 uppercase tracking-wider mb-1">Balance</p>
                <p className="text-3xl font-bold">{Math.abs(card.visual_data.ending_balance).toFixed(1)}</p>
              </div>
              {card.visual_data.status === 'positive' && (
                <div aria-label={`Current streak: ${card.visual_data.current_streak} weeks`}>
                  <p className="text-sm opacity-80 uppercase tracking-wider mb-1">Streak</p>
                  <p className="text-3xl font-bold">{card.visual_data.current_streak} <span className="text-base font-normal">wks</span></p>
                </div>
              )}
            </div>
          </div>
        );
      
      default:
        return null;
    }
  };

  return (
    <div
      className={`absolute inset-0 flex flex-col ${bgClass} ${textClass} transition-colors duration-500`}
      role="region"
      aria-label={card.title}
    >
      {/* Header / Nav */}
      <div className="p-6 flex justify-between items-center z-10">
        <button onClick={onClose} aria-label="Close report" className="p-2 rounded-full hover:bg-black/10 transition">
          <X className="w-6 h-6" aria-hidden="true" />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 flex flex-col justify-center px-8 pb-20 max-w-md mx-auto w-full relative z-0">
        <h2 className="text-4xl font-extrabold mb-6 leading-tight">{card.title}</h2>
        <p className="text-xl opacity-90 leading-relaxed mb-8">{card.body}</p>
        
        {renderVisualData()}
      </div>

      {/* Footer Controls */}
      <div className="absolute bottom-0 left-0 w-full p-6 flex justify-between items-center bg-gradient-to-t from-black/20 to-transparent">
        <button 
          onClick={onPrev} 
          disabled={isFirst}
          aria-label="Previous card"
          className={`p-4 rounded-full bg-white/20 backdrop-blur hover:bg-white/30 transition ${isFirst ? 'opacity-0 pointer-events-none' : ''}`}
        >
          <ArrowLeft className="w-6 h-6" aria-hidden="true" />
        </button>
        
        {isLast ? (
          <button 
            onClick={onClose}
            aria-label="Finish and close report"
            className="px-8 py-4 rounded-full bg-white text-gray-900 font-bold hover:scale-105 transition shadow-xl"
          >
            Done
          </button>
        ) : (
          <button 
            onClick={onNext}
            aria-label="Next card"
            className="p-4 rounded-full bg-white/20 backdrop-blur hover:bg-white/30 transition"
          >
            <ArrowRight className="w-6 h-6" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
};

export default WrappedCard;
