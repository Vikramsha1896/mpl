import React, { useState } from 'react';
import { setAdminSession, verifyAdminCredentials } from '../utils/auth.js';

export function AdminLogin({ onSuccess }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [shakeKey, setShakeKey] = useState(0);

  const handleSubmit = e => {
    e.preventDefault();
    const u = username.trim();
    if (!u || !password) {
      setError('Please enter both username and password.');
      setShakeKey(k => k + 1);
      return;
    }

    if (!verifyAdminCredentials(u, password)) {
      setError('Invalid username or password. Please try again.');
      setShakeKey(k => k + 1);
      return;
    }

    setError('');
    setAdminSession(u);
    onSuccess(u);
  };

  return (
    <div className="login-page">
      <div className={`login-card ${error ? 'has-error' : ''}`} key={shakeKey}>
        <div className="login-brand">
          <span className="brand-mark login-mark">M</span>
          <div>
            <b>MPL SEASON 04</b>
            <small>ADMIN CONSOLE</small>
          </div>
        </div>

        <h1>Admin sign in</h1>
        <p className="login-subtitle">Enter your auctioneer credentials to access bidding controls, Excel upload, and player management.</p>

        <form onSubmit={handleSubmit} noValidate>
          <label className="login-field">
            <span>USERNAME</span>
            <input
              type="text"
              className="search"
              autoComplete="username"
              autoFocus
              placeholder="Enter username"
              value={username}
              onChange={e => {
                setUsername(e.target.value);
                if (error) setError('');
              }}
            />
          </label>

          <label className="login-field">
            <span>PASSWORD</span>
            <div className="password-field">
              <input
                type={showPassword ? 'text' : 'password'}
                className="search"
                autoComplete="current-password"
                placeholder="Enter password"
                value={password}
                onChange={e => {
                  setPassword(e.target.value);
                  if (error) setError('');
                }}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(v => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </label>

          {error && <div className="login-error" role="alert">{error}</div>}

          <button type="submit" className="btn-login-submit">
            Sign in to Admin
          </button>
        </form>

        <div className="login-footer">
          <a href={import.meta.env.BASE_URL || '/'}>← Back to Live board</a>
        </div>
      </div>
    </div>
  );
}
