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
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }

  // Calculate total trees by counting settled positive weeks
  const totalTrees = user?.total_trees || 0;
  const streak = user?.current_streak || 0;

  return (
    <div className="min-h-screen pb-20 max-w-lg mx-auto w-full px-4 pt-6 animate-in fade-in">
      
      {/* Top Bar */}
      <div className="flex items-center gap-4 mb-6">
        <button onClick={() => navigate('/')} className="p-2 hover:bg-gray-100 rounded-full transition">
          <ArrowLeft className="w-6 h-6" />
        </button>
        <h1 className="text-2xl font-bold text-brand-text">My Forest</h1>
      </div>

      {/* Forest Visualization */}
      <TreeGrid records={records} />

      {/* Stats Row */}
      <div className="flex justify-between gap-4 mt-6">
        <div className="flex-1 bg-white p-4 rounded-2xl border border-gray-100 shadow-sm text-center">
          <p className="text-sm text-gray-500 uppercase tracking-wider mb-1">Current Streak</p>
          <p className="text-2xl font-bold text-brand-green">{streak} <span className="text-sm font-normal text-gray-500">weeks</span></p>
        </div>
        <div className="flex-1 bg-white p-4 rounded-2xl border border-gray-100 shadow-sm text-center">
          <p className="text-sm text-gray-500 uppercase tracking-wider mb-1">Total Trees</p>
          <p className="text-2xl font-bold text-brand-earth">{totalTrees} <span className="text-sm font-normal text-gray-500">planted</span></p>
        </div>
      </div>

      {/* History */}
      <div className="mt-8">
        <h3 className="text-lg font-bold text-brand-text mb-4">Past Reports</h3>
        
        {records.length === 0 ? (
          <p className="text-gray-400 text-center py-4">No past records found.</p>
        ) : (
          <div className="space-y-3">
            {records.map(record => (
              <div 
                key={record._id} 
                className={`bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex justify-between items-center ${record.status !== 'in_progress' ? 'cursor-pointer hover:border-brand-green transition group' : 'opacity-70'}`}
                onClick={() => {
                  if (record.status !== 'in_progress' && record.report_generated) {
                    navigate(`/report/${record.week_period}`);
                  }
                }}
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
                  {record.status !== 'in_progress' && <ExternalLink className="w-4 h-4 text-gray-400 group-hover:text-brand-green transition" />}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  );
};

export default ForestProfile;
