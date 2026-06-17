import React from 'react';
import { useAuth } from '../context/AuthContext';
import apiClient from '../api/apiClient';
import { useQuery } from '@tanstack/react-query';
import TreeGrid from '../components/TreeGrid';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const ForestProfile = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const { data: records = [], isLoading } = useQuery({
    queryKey: ['records', 'all'],
    queryFn: async () => {
      const res = await apiClient.get('/weekly-records');
      return res.data.data.records || [];
    }
  });

  if (isLoading) {
    return <div className="min-h-screen flex items-center justify-center" role="status" aria-live="polite">Loading...</div>;
  }

  const totalTrees = user?.total_trees || 0;
  const streak = user?.current_streak || 0;

  return (
    <main className="min-h-screen pb-20 max-w-lg mx-auto w-full px-4 pt-6 animate-in fade-in">
      
      {/* Top Bar */}
      <div className="flex items-center gap-4 mb-6">
        <button
          onClick={() => navigate('/')}
          aria-label="Go back to dashboard"
          className="p-2 hover:bg-gray-100 rounded-full transition"
        >
          <ArrowLeft className="w-6 h-6" aria-hidden="true" />
        </button>
        <h1 className="text-2xl font-bold text-brand-text">My Forest</h1>
      </div>

      {/* Forest Visualization */}
      <TreeGrid records={records} />

      {/* Stats Row */}
      <div className="flex justify-between gap-4 mt-6" role="group" aria-label="Forest statistics">
        <div className="flex-1 bg-white p-4 rounded-2xl border border-gray-100 shadow-sm text-center" aria-label={`Current streak: ${streak} weeks`}>
          <p className="text-sm text-gray-500 uppercase tracking-wider mb-1">Current Streak</p>
          <p className="text-2xl font-bold text-brand-green">{streak} <span className="text-sm font-normal text-gray-500">weeks</span></p>
        </div>
        <div className="flex-1 bg-white p-4 rounded-2xl border border-gray-100 shadow-sm text-center" aria-label={`Total trees planted: ${totalTrees}`}>
          <p className="text-sm text-gray-500 uppercase tracking-wider mb-1">Total Trees</p>
          <p className="text-2xl font-bold text-brand-earth">{totalTrees} <span className="text-sm font-normal text-gray-500">planted</span></p>
        </div>
      </div>

      {/* History */}
      <section aria-label="Past weekly reports" className="mt-8">
        <h2 className="text-lg font-bold text-brand-text mb-4">Past Reports</h2>
        
        {records.length === 0 ? (
          <p className="text-gray-400 text-center py-4" role="status">No past records found.</p>
        ) : (
          <ul className="space-y-3">
            {records.map(record => {
              const isClickable = record.status !== 'in_progress' && record.report_generated;
              return (
                <li key={record._id}>
                  <button
                    type="button"
                    disabled={!isClickable}
                    onClick={() => isClickable && navigate(`/report/${record.week_period}`)}
                    aria-label={`${record.week_label || record.week_period} — ${record.status.replace('_', ' ')}, balance ${Math.abs(record.ending_balance || 0).toFixed(1)} kg`}
                    className={`w-full bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex justify-between items-center text-left ${isClickable ? 'cursor-pointer hover:border-brand-green transition group' : 'opacity-70 cursor-default'}`}
                  >
                    <div>
                      <p className="font-bold text-brand-text group-hover:text-brand-green transition">{record.week_label || record.week_period}</p>
                      <p className="text-xs text-gray-500 capitalize">{record.status.replace('_', ' ')}</p>
                    </div>
                    
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className={`font-bold ${record.status === 'debt' ? 'text-brand-red' : (record.status === 'positive' ? 'text-brand-green' : 'text-gray-500')}`}>
                          {record.status === 'debt' ? '-' : (record.status === 'positive' ? '+' : '')}
                          {Math.abs(record.ending_balance || 0).toFixed(1)}
                        </p>
                        <p className="text-xs text-gray-400">balance</p>
                      </div>
                      {isClickable && <ExternalLink className="w-4 h-4 text-gray-400 group-hover:text-brand-green transition" aria-hidden="true" />}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

    </main>
  );
};

export default ForestProfile;
