import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import apiClient from '../api/apiClient';
import { useAuth } from '../context/AuthContext';

const Onboarding = () => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    household_size: 1,
    diet_type: 'vegetarian',
    primary_transport_mode: 'two_wheeler',
    vehicle_fuel_type: 'petrol',
  });
  const [isLogin, setIsLogin] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (isLogin) {
        const res = await apiClient.post('/auth/login', {
          email: formData.email,
          password: formData.password
        });
        login(res.data.data.user, res.data.token);
        navigate('/');
      } else {
        const payload = { ...formData };
        if (payload.primary_transport_mode === 'none' || payload.primary_transport_mode === 'public_transport') {
          payload.vehicle_fuel_type = 'none';
        }
        
        const res = await apiClient.post('/auth/signup', payload);
        login(res.data.data.user, res.data.token);
        navigate('/');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'An error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const showVehicleFuel = formData.primary_transport_mode === 'two_wheeler' || formData.primary_transport_mode === 'four_wheeler';

  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <div className="bg-white p-8 rounded-3xl shadow-lg border border-gray-100 max-w-md w-full">
        <h1 className="text-3xl font-extrabold text-brand-green mb-2 text-center">
          {isLogin ? 'Welcome Back' : 'Join Carbon Bank'}
        </h1>
        <p className="text-gray-500 text-center mb-8">
          {isLogin ? 'Login to check your carbon balance.' : 'Set up your personalized carbon budget.'}
        </p>

        {error && (
          <div className="bg-red-50 text-brand-red p-3 rounded-lg mb-6 text-sm border border-red-100" role="alert" aria-live="assertive">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5" aria-busy={loading} noValidate>
          {!isLogin && (
            <div>
              <label htmlFor="onboarding-name" className="block text-sm font-medium text-gray-700 mb-1">Name</label>
              <input
                id="onboarding-name"
                type="text"
                name="name"
                required
                autoComplete="name"
                className="w-full px-4 py-2 rounded-xl border border-gray-300 focus:border-brand-green focus:ring-1 focus:ring-brand-green outline-none transition"
                value={formData.name}
                onChange={handleChange}
              />
            </div>
          )}

          <div>
            <label htmlFor="onboarding-email" className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input
              id="onboarding-email"
              type="email"
              name="email"
              required
              autoComplete="email"
              className="w-full px-4 py-2 rounded-xl border border-gray-300 focus:border-brand-green focus:ring-1 focus:ring-brand-green outline-none transition"
              value={formData.email}
              onChange={handleChange}
            />
          </div>

          <div>
            <label htmlFor="onboarding-password" className="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <input
              id="onboarding-password"
              type="password"
              name="password"
              required
              minLength={8}
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              className="w-full px-4 py-2 rounded-xl border border-gray-300 focus:border-brand-green focus:ring-1 focus:ring-brand-green outline-none transition"
              value={formData.password}
              onChange={handleChange}
            />
          </div>

          {!isLogin && (
            <>
              <div>
                <label htmlFor="onboarding-household" className="block text-sm font-medium text-gray-700 mb-1">Household Size</label>
                <input
                  id="onboarding-household"
                  type="number"
                  name="household_size"
                  min="1"
                  max="20"
                  required
                  className="w-full px-4 py-2 rounded-xl border border-gray-300 focus:border-brand-green focus:ring-1 focus:ring-brand-green outline-none transition"
                  value={formData.household_size}
                  onChange={handleChange}
                />
              </div>

              <div>
                <label htmlFor="onboarding-diet" className="block text-sm font-medium text-gray-700 mb-1">Diet Type</label>
                <select
                  id="onboarding-diet"
                  name="diet_type"
                  className="w-full px-4 py-2 rounded-xl border border-gray-300 focus:border-brand-green focus:ring-1 focus:ring-brand-green outline-none transition"
                  value={formData.diet_type}
                  onChange={handleChange}
                >
                  <option value="vegan">Vegan</option>
                  <option value="vegetarian">Vegetarian</option>
                  <option value="eggetarian">Eggetarian</option>
                  <option value="non_vegetarian">Non-Vegetarian</option>
                </select>
              </div>

              <div>
                <label htmlFor="onboarding-transport" className="block text-sm font-medium text-gray-700 mb-1">Primary Transport Mode</label>
                <select
                  id="onboarding-transport"
                  name="primary_transport_mode"
                  className="w-full px-4 py-2 rounded-xl border border-gray-300 focus:border-brand-green focus:ring-1 focus:ring-brand-green outline-none transition"
                  value={formData.primary_transport_mode}
                  onChange={handleChange}
                >
                  <option value="none">None</option>
                  <option value="two_wheeler">Two Wheeler</option>
                  <option value="four_wheeler">Four Wheeler</option>
                  <option value="public_transport">Public Transport</option>
                </select>
              </div>

              {showVehicleFuel && (
                <div>
                  <label htmlFor="onboarding-fuel" className="block text-sm font-medium text-gray-700 mb-1">Vehicle Fuel Type</label>
                  <select
                    id="onboarding-fuel"
                    name="vehicle_fuel_type"
                    className="w-full px-4 py-2 rounded-xl border border-gray-300 focus:border-brand-green focus:ring-1 focus:ring-brand-green outline-none transition"
                    value={formData.vehicle_fuel_type}
                    onChange={handleChange}
                  >
                    <option value="petrol">Petrol</option>
                    <option value="diesel">Diesel</option>
                    <option value="cng">CNG</option>
                    <option value="electric">Electric</option>
                  </select>
                </div>
              )}
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-brand-green text-white font-bold text-lg hover:bg-green-700 transition shadow-md disabled:opacity-70 mt-4"
          >
            {loading ? 'Processing...' : (isLogin ? 'Login' : 'Create Account')}
          </button>
        </form>

        <p className="text-center mt-6 text-gray-500 text-sm">
          {isLogin ? "Don't have an account? " : "Already have an account? "}
          <button 
            onClick={() => setIsLogin(!isLogin)} 
            className="text-brand-green font-semibold hover:underline"
          >
            {isLogin ? 'Sign up' : 'Log in'}
          </button>
        </p>
      </div>
    </main>
  );
};

export default Onboarding;
