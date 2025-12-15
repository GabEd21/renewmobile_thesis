import React, { useState } from 'react';

function Auth({ onSignUp, onLogin, appLoading, appError }) {
  const [isLoginView, setIsLoginView] = useState(true);

  // State for forms
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState('customer'); // Default role

  const handleSignUpSubmit = (e) => {
    e.preventDefault();
    if (!name || !email || !password || !role) {
      // Basic validation, though App.jsx will handle Firebase errors
      return;
    }
    onSignUp(name, email, password, role);
  };

  const handleLoginSubmit = (e) => {
    e.preventDefault();
    onLogin(email, password);
  };

  const clearForm = () => {
    setEmail('');
    setPassword('');
    setName('');
    setRole('customer');
  }

  const toggleView = (view) => {
    clearForm();
    setIsLoginView(view);
  }

  return (
    <div className="container">
      <div className="row justify-content-center">
        <div className="col-md-8 col-lg-6">
          <div className="card mt-5 shadow-sm">
            <div className="card-header">
              <ul className="nav nav-tabs card-header-tabs">
                <li className="nav-item">
                  <button className={`nav-link ${isLoginView ? 'active' : ''}`} onClick={() => toggleView(true)}>Login</button>
                </li>
                <li className="nav-item">
                  <button className={`nav-link ${!isLoginView ? 'active' : ''}`} onClick={() => toggleView(false)}>Sign Up</button>
                </li>
              </ul>
            </div>
            <div className="card-body p-4">
              {appError && <div className="alert alert-danger">{appError}</div>}
              
              {isLoginView ? (
                // Login Form
                <form onSubmit={handleLoginSubmit}>
                  <h5 className="card-title mb-4">Login to Your Account</h5>
                  <div className="mb-3">
                    <label htmlFor="loginEmail" className="form-label">Email address</label>
                    <input
                      type="email"
                      className="form-control"
                      id="loginEmail"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div className="mb-3">
                    <label htmlFor="loginPassword" className="form-label">Password</label>
                    <input
                      type="password"
                      className="form-control"
                      id="loginPassword"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                  </div>
                  <button type="submit" className="btn btn-primary w-100 mt-3" disabled={appLoading}>
                    {appLoading ? 'Logging in...' : <><i className="bi bi-box-arrow-in-right me-2"></i>Login</>}
                  </button>
                </form>
              ) : (
                // Sign Up Form
                <form onSubmit={handleSignUpSubmit}>
                  <h5 className="card-title mb-4">Create a New Account</h5>
                  <div className="mb-3">
                    <label htmlFor="signupName" className="form-label">Full Name</label>
                    <input
                      type="text"
                      className="form-control"
                      id="signupName"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="mb-3">
                    <label htmlFor="signupEmail" className="form-label">Email address</label>
                    <input
                      type="email"
                      className="form-control"
                      id="signupEmail"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div className="mb-3">
                    <label htmlFor="signupPassword" className="form-label">Password</label>
                    <input
                      type="password"
                      className="form-control"
                      id="signupPassword"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                  </div>
                  <div className="mb-3">
                    <label htmlFor="signupRole" className="form-label">I am a...</label>
                    <select
                      id="signupRole"
                      className="form-select"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                    >
                      <option value="customer">Customer</option>
                      <option value="merchant">Merchant</option>
                      <option value="recycler">Recycler</option>
                    </select>
                  </div>
                  <button type="submit" className="btn btn-success w-100 mt-3" disabled={appLoading}>
                    {appLoading ? 'Signing up...' : <><i className="bi bi-person-plus-fill me-2"></i>Sign Up</>}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Auth;