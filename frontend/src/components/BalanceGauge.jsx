import React from 'react';

const BalanceGauge = ({ balance, budget }) => {
  // If user is in debt, balance is negative. We cap the percentage at 100% or 0% for the bar.
  const isDebt = balance < 0;
  
  // Amount spent
  const spent = isDebt ? budget + Math.abs(balance) : budget - balance;
  
  const percentageSpent = Math.min((spent / budget) * 100, 100);
  
  let barColor = 'bg-brand-green';
  if (isDebt) {
    barColor = 'bg-brand-red';
  } else if (percentageSpent > 80) {
    barColor = 'bg-brand-amber';
  }

  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
      <h3 className="text-lg font-semibold text-brand-text mb-4">Carbon Balance</h3>
      
      <div className="flex justify-between items-end mb-2">
        <div>
          <p className="text-sm text-gray-500 mb-1">{isDebt ? 'Debt' : 'Remaining'}</p>
          <p className={`text-3xl font-bold ${isDebt ? 'text-brand-red' : 'text-brand-green'}`}>
            {Math.abs(balance).toFixed(1)} <span className="text-base font-normal text-gray-500">kg CO₂e</span>
          </p>
        </div>
        <div className="text-right">
          <p className="text-sm text-gray-500 mb-1">Budget</p>
          <p className="text-lg font-medium text-brand-text">{budget.toFixed(1)}</p>
        </div>
      </div>

      {/* Progress Bar Container */}
      <div className="h-4 w-full bg-gray-100 rounded-full overflow-hidden mt-4 relative">
        <div 
          className={`h-full rounded-full transition-all duration-500 ease-out ${barColor}`}
          style={{ width: `${percentageSpent}%` }}
        />
      </div>
      
      <div className="flex justify-between mt-2 text-xs text-gray-400">
        <span>0</span>
        <span>{percentageSpent.toFixed(0)}% Used</span>
      </div>
    </div>
  );
};

export default BalanceGauge;
