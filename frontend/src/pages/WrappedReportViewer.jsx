import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import apiClient from '../api/apiClient';
import WrappedCard from '../components/WrappedCard';

const WrappedReportViewer = () => {
  const { period } = useParams();
  const navigate = useNavigate();
  
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [currentCardIndex, setCurrentCardIndex] = useState(0);

  useEffect(() => {
    const fetchReport = async () => {
      try {
        const res = await apiClient.get(`/wrapped-reports/${period}`);
        setReport(res.data.data.report);
      } catch (err) {
        console.error(err);
        setError('Report not found or not generated yet.');
      } finally {
        setLoading(false);
      }
    };
    
    if (period) {
      fetchReport();
    }
  }, [period]);

  const handleNext = () => {
    if (report && currentCardIndex < report.cards.length - 1) {
      setCurrentCardIndex(prev => prev + 1);
    }
  };

  const handlePrev = () => {
    if (currentCardIndex > 0) {
      setCurrentCardIndex(prev => prev - 1);
    }
  };

  const handleClose = () => {
    navigate('/forest');
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-black text-white">Loading your wrap...</div>;
  if (error || !report) return <div className="min-h-screen flex items-center justify-center bg-black text-white">{error}</div>;

  return (
    <div className="fixed inset-0 bg-black overflow-hidden flex justify-center w-full max-w-lg mx-auto sm:h-[800px] sm:relative sm:my-8 sm:rounded-[40px] sm:shadow-2xl">
      {/* Progress Bars */}
      <div className="absolute top-0 left-0 w-full p-4 flex gap-2 z-50">
        {report.cards.map((_, idx) => (
          <div key={idx} className="h-1 flex-1 bg-white/30 rounded-full overflow-hidden">
            <div 
              className="h-full bg-white transition-all duration-300"
              style={{ width: idx < currentCardIndex ? '100%' : (idx === currentCardIndex ? '100%' : '0%') }}
            />
          </div>
        ))}
      </div>

      {/* Cards container */}
      <div className="relative w-full h-full">
        {report.cards.map((card, idx) => (
          <WrappedCard 
            key={idx}
            card={card}
            isActive={idx === currentCardIndex}
            onNext={handleNext}
            onPrev={handlePrev}
            onClose={handleClose}
            isFirst={idx === 0}
            isLast={idx === report.cards.length - 1}
          />
        ))}
      </div>
    </div>
  );
};

export default WrappedReportViewer;
