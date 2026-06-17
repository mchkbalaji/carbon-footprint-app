import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Leaf, ShieldCheck, TreePine, BarChart3, ArrowRight, UploadCloud, BrainCircuit } from 'lucide-react';
import { motion } from 'framer-motion';

// ─── Animation Variants (extracted for readability) ──────────────────────────

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.2 }
  }
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: "easeOut" } }
};

// ─── Feature Data ────────────────────────────────────────────────────────────

const FEATURES = [
  {
    icon: <BrainCircuit className="w-8 h-8" aria-hidden="true" />,
    title: "1. AI Auto-Logging",
    desc: "Don't search for items manually. Upload a grocery receipt or type 'I filled 10L petrol' and our Gemini AI extracts, categorizes, and calculates the footprint instantly.",
    color: "bg-purple-50 text-purple-600"
  },
  {
    icon: <ShieldCheck className="w-8 h-8" aria-hidden="true" />,
    title: "2. Personalized Budget",
    desc: "We calculate your monthly CO₂e allowance based on your household size, diet, and transport habits. No generic averages, just realistic personal goals.",
    color: "bg-blue-50 text-blue-600"
  },
  {
    icon: <TreePine className="w-8 h-8" aria-hidden="true" />,
    title: "3. Grow your Forest",
    desc: "Finish the month with a positive balance to earn a tree for your virtual forest. Go into debt, and it carries over to next month like a real bank.",
    color: "bg-green-50 text-brand-green"
  }
];

// ─── Component ───────────────────────────────────────────────────────────────

const LandingPage = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#1E1E1E] font-sans overflow-x-hidden selection:bg-brand-green selection:text-white">
      
      {/* Skip to content link (WCAG 2.4.1) */}
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Navbar */}
      <header role="banner">
        <motion.nav 
          aria-label="Primary navigation"
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.5 }}
          className="w-full py-6 px-4 md:px-12 flex justify-between items-center max-w-7xl mx-auto"
        >
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-gradient-to-br from-brand-green to-[#4CAF50] rounded-2xl flex items-center justify-center transform -rotate-6 shadow-lg" aria-hidden="true">
              <Leaf className="w-6 h-6 text-white" />
            </div>
            <span className="font-black text-2xl tracking-tighter">Carbon<span className="text-brand-green">Bank</span></span>
          </div>
          <div className="flex items-center gap-6">
            <button 
              onClick={() => navigate('/onboarding')}
              className="font-semibold text-gray-500 hover:text-black transition"
            >
              Log in
            </button>
            <motion.button 
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => navigate('/onboarding')}
              className="px-6 py-2.5 bg-black text-white rounded-full font-bold shadow-xl hover:shadow-2xl transition"
            >
              Get Started
            </motion.button>
          </div>
        </motion.nav>
      </header>

      <main id="main-content">
        {/* Hero Section */}
        <section className="relative pt-24 pb-32 px-4 max-w-7xl mx-auto flex flex-col items-center text-center" aria-labelledby="hero-heading">
          {/* Background Decorative Blobs */}
          <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-[#4CAF50]/10 rounded-full blur-[100px] -z-10 mix-blend-multiply" aria-hidden="true" />
          <div className="absolute top-1/3 right-1/4 w-96 h-96 bg-brand-earth/10 rounded-full blur-[100px] -z-10 mix-blend-multiply" aria-hidden="true" />
          
          <motion.div 
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="flex flex-col items-center z-10"
          >
            <motion.div variants={itemVariants} className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-gray-200 shadow-sm text-gray-600 font-semibold text-sm mb-8" aria-label="Powered by Gemini AI">
              <span className="relative flex h-2.5 w-2.5 mr-1" aria-hidden="true">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#4CAF50] opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#4CAF50]"></span>
              </span>
              Powered by Gemini AI
            </motion.div>

            <motion.h1 id="hero-heading" variants={itemVariants} className="text-6xl md:text-8xl font-black tracking-tighter leading-[1.05] mb-8 max-w-5xl">
              Treat your carbon footprint like a <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-green to-[#81C784]">bank account.</span>
            </motion.h1>
            
            <motion.p variants={itemVariants} className="text-xl md:text-2xl text-gray-500 mb-12 max-w-3xl leading-relaxed font-medium">
              Stop guessing your impact. Upload receipts or type what you bought, and let AI instantly calculate and track your CO₂ budget. Grow a virtual forest when you stay out of debt.
            </motion.p>
            
            <motion.div variants={itemVariants} className="flex flex-col sm:flex-row gap-4">
              <motion.button 
                whileHover={{ scale: 1.05, y: -2 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => navigate('/onboarding')}
                className="px-8 py-4 bg-brand-green text-white rounded-full font-bold text-lg shadow-xl shadow-green-900/20 flex items-center justify-center gap-2"
              >
                Open your free account <ArrowRight className="w-5 h-5" aria-hidden="true" />
              </motion.button>
            </motion.div>
          </motion.div>

          {/* Floating UI Elements Mockup (decorative) */}
          <motion.div 
            initial={{ opacity: 0, y: 100 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, delay: 0.6, ease: "easeOut" }}
            className="mt-24 relative w-full max-w-5xl mx-auto h-[400px]"
            aria-hidden="true"
          >
            {/* Glassmorphism Card 1 */}
            <motion.div 
              animate={{ y: [0, -15, 0] }}
              transition={{ repeat: Infinity, duration: 6, ease: "easeInOut" }}
              className="absolute top-0 left-10 md:left-24 bg-white/70 backdrop-blur-xl border border-white p-6 rounded-3xl shadow-2xl w-64 z-20"
            >
               <div className="w-12 h-12 bg-blue-50 text-blue-500 rounded-full flex items-center justify-center mb-4">
                 <UploadCloud className="w-6 h-6" />
               </div>
               <p className="font-bold text-lg mb-1">OCR Receipt Scan</p>
               <p className="text-sm text-gray-500">"Scanned Target Receipt: Extracted 12 items instantly."</p>
            </motion.div>

            {/* Glassmorphism Card 2 */}
            <motion.div 
              animate={{ y: [0, 20, 0] }}
              transition={{ repeat: Infinity, duration: 7, ease: "easeInOut", delay: 1 }}
              className="absolute top-20 right-10 md:right-24 bg-white/70 backdrop-blur-xl border border-white p-6 rounded-3xl shadow-2xl w-72 z-20"
            >
               <div className="flex justify-between items-end mb-4">
                 <div>
                   <p className="text-sm text-gray-500 font-semibold">Remaining Balance</p>
                   <p className="text-4xl font-black text-brand-green">142.5<span className="text-xl text-gray-400">kg</span></p>
                 </div>
                 <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center">🌱</div>
               </div>
               <div className="w-full bg-gray-200 rounded-full h-3">
                 <div className="bg-brand-green h-3 rounded-full w-[70%]"></div>
               </div>
            </motion.div>

            {/* Glassmorphism Card 3 */}
            <motion.div 
              animate={{ y: [0, -10, 0] }}
              transition={{ repeat: Infinity, duration: 5, ease: "easeInOut", delay: 2 }}
              className="absolute bottom-10 left-1/2 -translate-x-1/2 bg-white/70 backdrop-blur-xl border border-white p-6 rounded-3xl shadow-2xl w-80 z-20 flex items-center gap-4"
            >
               <div className="w-14 h-14 bg-purple-50 text-purple-600 rounded-2xl flex items-center justify-center shrink-0">
                 <BrainCircuit className="w-7 h-7" />
               </div>
               <div>
                 <p className="text-sm text-gray-500 font-semibold mb-1">AI Suggestion</p>
                 <p className="text-sm font-bold leading-snug">"Switching to oat milk could save you 4.2kg CO₂e next week."</p>
               </div>
            </motion.div>
          </motion.div>
        </section>

        {/* Features Grid */}
        <section className="py-32 bg-white px-4 border-t border-gray-100 relative" aria-labelledby="features-heading">
          <div className="max-w-7xl mx-auto">
            <div className="text-center mb-20">
              <h2 id="features-heading" className="text-4xl md:text-5xl font-black mb-6 tracking-tight">How CarbonBank works</h2>
              <p className="text-gray-500 text-xl font-medium">A radically simple approach to climate action.</p>
            </div>

            <div className="grid md:grid-cols-3 gap-12">
              {FEATURES.map((feat, i) => (
                <motion.article 
                  key={i}
                  whileHover={{ y: -10 }}
                  className="flex flex-col bg-[#FAFAFA] p-8 rounded-[2rem] border border-gray-100 transition-all hover:shadow-xl"
                  aria-label={feat.title}
                >
                  <div className={`w-16 h-16 ${feat.color} rounded-2xl flex items-center justify-center mb-8 shadow-sm`} aria-hidden="true">
                    {feat.icon}
                  </div>
                  <h3 className="text-2xl font-bold mb-4">{feat.title}</h3>
                  <p className="text-gray-500 leading-relaxed text-lg font-medium">
                    {feat.desc}
                  </p>
                </motion.article>
              ))}
            </div>
          </div>
        </section>

        {/* CTA Section */}
        <section className="py-32 px-4 bg-black text-white text-center relative overflow-hidden" aria-labelledby="cta-heading">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-green-900/40 via-black to-black" aria-hidden="true" />
          <div className="relative z-10 max-w-4xl mx-auto">
            <h2 id="cta-heading" className="text-5xl md:text-7xl font-black mb-8 tracking-tighter">Balance your footprint.</h2>
            <p className="text-xl text-gray-400 mb-12 font-medium max-w-2xl mx-auto">Join thousands of others tracking their carbon budget and planting real impact.</p>
            <motion.button 
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => navigate('/onboarding')}
              className="px-10 py-5 bg-white text-black rounded-full font-bold text-xl hover:bg-gray-100 transition shadow-2xl"
            >
              Create your free account
            </motion.button>
          </div>
        </section>
      </main>

    </div>
  );
};

export default LandingPage;
