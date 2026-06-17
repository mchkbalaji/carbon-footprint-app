import React, { useState, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import apiClient from '../api/apiClient';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import BalanceGauge from '../components/BalanceGauge';
import LogActivityModal from '../components/LogActivityModal';
import { PlusCircle, TreePine, History, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Inline SVG arrow icon (avoids extra lucide import for a single icon) */
const ArrowRightIcon = ({ className }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
  </svg>
);

/**
 * Compute a "15 Jun – 21 Jun 2026" label for the current ISO week (Mon–Sun).
 * Pure client-side — no loading time, no API dependency.
 */
function getCurrentWeekLabel() {
  const now = new Date();
  const dayOfWeek = (now.getDay() + 6) % 7; // ISO: Mon=0, Sun=6
  const monday = new Date(now);
  monday.setDate(now.getDate() - dayOfWeek);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const fmt = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return `${fmt(monday)} – ${fmt(sunday)} ${sunday.getFullYear()}`;
}

// ─── Quick Action Categories ─────────────────────────────────────────────────

const QUICK_ACTIONS = [
  { id: 'grocery', icon: '🛒', label: 'Grocery' },
  { id: 'fuel', icon: '⛽', label: 'Fuel' },
  { id: 'other', icon: '📦', label: 'Other' },
];

// ─── Dashboard Component ─────────────────────────────────────────────────────

const Dashboard = () => {
  const { user, logout, updateContextUser } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [defaultCategory, setDefaultCategory] = useState('grocery');

  // Fetch current user data (for real-time balance)
  const { data: userData, isLoading: userLoading } = useQuery({
    queryKey: ['user', 'me'],
    queryFn: async () => {
      const res = await apiClient.get('/users/me');
      updateContextUser(res.data.data.user);
      return res.data.data.user;
    },
    initialData: user,
  });

  const userInfo = userData || user;
  const weekLabel = useMemo(() => getCurrentWeekLabel(), []);

  // Fetch current week activities
  const { data: activities = [], isLoading: activitiesLoading } = useQuery({
    queryKey: ['activities', 'current-week'],
    queryFn: async () => {
      const res = await apiClient.get(`/activities`);
      return res.data.data.activities || [];
    }
  });

  // Fetch weekly records to see if there is a past report
  const { data: records = [] } = useQuery({
    queryKey: ['records', 'all'],
    queryFn: async () => {
      const res = await apiClient.get('/weekly-records');
      return res.data.data.records || [];
    }
  });

  const balance = userInfo?.current_week_balance || 0;
  const budget = userInfo?.weekly_budget_kgco2e || 0;
  const debt = userInfo?.carried_over_debt || 0;

  const handleOpenModal = (category) => {
    setDefaultCategory(category);
    setIsModalOpen(true);
  };

  const handleActivityLogged = () => {
    queryClient.invalidateQueries(['user', 'me']);
    queryClient.invalidateQueries(['activities', 'current-week']);
  };

  const lastSettledRecord = records.find(r => r.status !== 'in_progress' && r.report_generated);

  const handleViewLastReport = () => {
    if (lastSettledRecord) {
      navigate(`/report/${lastSettledRecord.week_period}`);
    }
  };

  if (userLoading && !userInfo) {
    return <div className="min-h-screen flex items-center justify-center" role="status" aria-live="polite">Loading...</div>;
  }

  return (
    <main className="min-h-screen pb-20 max-w-lg mx-auto w-full px-4 pt-8 animate-in fade-in">
      {/* Header */}
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-green">Hello, {userInfo?.name?.split(' ')[0]}</h1>
          <p className="text-gray-500 text-sm">{weekLabel || 'Loading week...'}</p>
        </div>
        <button
          onClick={logout}
          aria-label="Log out"
          className="p-2 bg-white rounded-full shadow-sm text-gray-500 hover:text-brand-red transition"
        >
          <LogOut className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {debt > 0 && (
        <div className="bg-orange-50 border border-orange-200 text-brand-red p-3 rounded-xl mb-6 text-sm font-medium" role="alert">
          ⚠️ You started this week with {debt.toFixed(1)} kg CO₂e debt.
        </div>
      )}

      {/* Main Balance Gauge */}
      <BalanceGauge balance={balance} budget={budget} />

      {/* Quick Actions */}
      <section aria-label="Quick actions" className="grid grid-cols-3 gap-3 mt-6">
        {QUICK_ACTIONS.map(cat => (
          <button 
            key={cat.id}
            onClick={() => handleOpenModal(cat.id)}
            aria-label={`Log ${cat.label} activity`}
            className="bg-white p-3 rounded-2xl shadow-sm border border-gray-100 flex flex-col items-center hover:border-brand-green hover:shadow-md transition group"
          >
            <div className="w-10 h-10 bg-green-50 rounded-full flex items-center justify-center mb-2 group-hover:bg-green-100 transition" aria-hidden="true">
              <span className="text-xl">{cat.icon}</span>
            </div>
            <span className="font-semibold text-brand-text text-xs">{cat.label}</span>
          </button>
        ))}
      </section>

      {/* Recent Activity */}
      <section aria-label="Recent activity" className="mt-8">
        <h2 className="text-lg font-bold text-brand-text mb-4">Recent Activity</h2>
        
        {activitiesLoading ? (
          <div className="text-center py-4 text-gray-400" role="status" aria-live="polite">Loading activities...</div>
        ) : activities.length === 0 ? (
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 text-center text-gray-400" role="status">
            No activities logged this week.
          </div>
        ) : (
          <ul className="space-y-3">
            {activities.slice(0, 5).map(act => (
              <li key={act._id} className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-gray-50 rounded-full flex items-center justify-center text-lg" aria-hidden="true">
                    {act.category === 'grocery' ? '🥬' : '⛽'}
                  </div>
                  <div>
                    <p className="font-semibold text-brand-text capitalize">
                      {act.input_method === 'natural_language' ? 'Smart Log' : act.category}
                    </p>
                    <p className="text-xs text-gray-500">
                      {new Date(act.logged_at).toLocaleDateString()} • {act.line_items.length} item(s)
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-bold text-brand-red">-{act.total_co2e.toFixed(1)}</p>
                  <p className="text-xs text-gray-400">kg</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Weekly Report Action */}
      <div className="mt-10 mb-20 text-center">
        <button 
          onClick={handleViewLastReport}
          disabled={!lastSettledRecord}
          className={`px-6 py-3 rounded-xl font-bold transition shadow-lg w-full flex items-center justify-center gap-2 ${
            lastSettledRecord 
              ? 'bg-brand-text text-white hover:bg-black' 
              : 'bg-gray-100 text-gray-400 cursor-not-allowed'
          }`}
        >
          <span>{lastSettledRecord ? "View Last Week's Report" : "Your first report will be available next week!"}</span>
          {lastSettledRecord && <ArrowRightIcon className="w-4 h-4" />}
        </button>
      </div>

      {/* Bottom Nav Bar */}
      <nav aria-label="Main navigation" className="fixed bottom-0 left-0 w-full bg-white/80 backdrop-blur-md border-t border-gray-200 pb-safe z-40">
        <div className="max-w-lg mx-auto flex justify-around p-3">
          <button className="p-2 flex flex-col items-center text-brand-green" aria-current="page" aria-label="Today's dashboard">
            <History className="w-6 h-6 mb-1" aria-hidden="true" />
            <span className="text-[10px] font-bold">Today</span>
          </button>
          
          <button 
            onClick={() => handleOpenModal('grocery')}
            aria-label="Log new activity"
            className="p-3 bg-brand-green text-white rounded-full -mt-6 shadow-lg hover:bg-green-700 transition transform hover:scale-105"
          >
            <PlusCircle className="w-8 h-8" aria-hidden="true" />
          </button>
          
          <button 
            onClick={() => navigate('/forest')}
            aria-label="View your forest"
            className="p-2 flex flex-col items-center text-gray-400 hover:text-brand-green transition"
          >
            <TreePine className="w-6 h-6 mb-1" aria-hidden="true" />
            <span className="text-[10px] font-bold">Forest</span>
          </button>
        </div>
      </nav>

      <LogActivityModal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)} 
        onActivityLogged={handleActivityLogged}
        defaultCategory={defaultCategory}
      />
    </main>
  );
};

export default Dashboard;
