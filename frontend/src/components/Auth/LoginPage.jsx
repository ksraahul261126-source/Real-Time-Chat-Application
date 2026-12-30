import { useState, useEffect, useContext } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { AuthContext } from '../../context/AuthContext';
import styles from './LoginPage.module.css';

const LoginPage = () => {
  const [phoneNumber, setPhoneNumber] = useState('');
  const [step, setStep] = useState(1); // 1: Phone, 2: Login/Register Form
  const [isNewUser, setIsNewUser] = useState(false);
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [gender, setGender] = useState('male');
  const [googleProfile, setGoogleProfile] = useState(null);
  const [error, setError] = useState('');

  const { login } = useContext(AuthContext);
  const navigate = useNavigate();

  const API_URL = 'http://localhost:3000/api/auth';

  useEffect(() => {
    window.onGoogleCredentialResponse = async (response) => {
      const jwtToken = response.credential;
      try {
        const res = await axios.post(`${API_URL}/google`, {
          token: jwtToken,
          credential: jwtToken
        });
        if (res.data.isNewUser) {
          setGoogleProfile({ ...res.data.googleProfile, credential: res.data.credential || jwtToken });
          setName(res.data.googleProfile?.name || '');
          setDescription('Hey there! I am using Chat.');
          setGender('male');
          setStep(3);
        } else {
          login(res.data.token, res.data.user);
          navigate('/');
        }
      } catch (err) {
        setError(err.response?.data?.error || 'Google login failed');
      }
    };

    if (window.google?.accounts?.id) {
      window.google.accounts.id.initialize({
        client_id: "787139444510-h1rrubg0k1f379gefng0ua4p69g9u2vo.apps.googleusercontent.com",
        callback: window.handleCredentialResponse,
        context: "signin",
        ux_mode: "popup",
        auto_prompt: false
      });
      const signinBtn = document.querySelector('.g_id_signin');
      if (signinBtn) {
        window.google.accounts.id.renderButton(signinBtn, {
          type: "standard",
          shape: "rectangular",
          theme: "outline",
          text: "signin_with",
          size: "large",
          logo_alignment: "left"
        });
      }
    }
  }, [login, navigate]);

  const handlePhoneSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!phoneNumber) return setError('Please enter a phone number');

    try {
      const res = await axios.post(`${API_URL}/check`, { phoneNumber });
      setIsNewUser(!res.data.exists);
      setStep(2);
    } catch {
      setError('Error connecting to server. Is the backend running?');
    }
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setError('');

    try {
      if (isNewUser) {
        // Register
        if (!name || !password) return setError('Name and Password are required');
        const res = await axios.post(`${API_URL}/register`, {
          phoneNumber, password, name, description, gender
        });
        login(res.data.token, res.data.user);
        navigate('/');
      } else {
        // Login
        if (!password) return setError('Password is required');
        const res = await axios.post(`${API_URL}/login`, {
          phoneNumber, password
        });
        login(res.data.token, res.data.user);
        navigate('/');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Authentication failed');
    }
  };

  const handleGoogleRegisterSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!name) return setError('Please enter your name');

    try {
      const res = await axios.post(`${API_URL}/google/register`, {
        credential: googleProfile?.credential,
        name,
        description,
        gender,
        phoneNumber: phoneNumber || googleProfile?.email
      });
      login(res.data.token, res.data.user);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed');
    }
  };

  return (
    <div className={styles.loginContainer}>
      <div className={styles.loginCard}>
        <div className={styles.header}>
          <h2>{step === 1 ? 'Welcome to Chat' : step === 3 ? 'Complete Profile' : isNewUser ? 'Create Profile' : 'Welcome Back'}</h2>
          <p>{step === 1 ? 'Enter your phone number to get started' : step === 3 ? 'Please provide your personal details' : 'Please verify your identity'}</p>
        </div>

        {error && <div className={styles.errorBanner}>{error}</div>}

        {step === 1 ? (
          <>
            <form onSubmit={handlePhoneSubmit} className={styles.form}>
              <div className={styles.inputGroup}>
                <label>Phone Number</label>
                <input
                  type="tel"
                  placeholder="+1234567890"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  autoFocus
                />
              </div>
              <button type="submit" className={styles.primaryButton}>Continue</button>
            </form>

            <div className={styles.divider}>
              <span>OR</span>
            </div>

            <div className={styles.googleSection}>
              <div id="g_id_onload"
                   data-client_id="787139444510-h1rrubg0k1f379gefng0ua4p69g9u2vo.apps.googleusercontent.com"
                   data-context="signin"
                   data-ux_mode="popup"
                   data-callback="handleCredentialResponse"
                   data-auto_prompt="false">
              </div>

              <div className="g_id_signin"
                   data-type="standard"
                   data-shape="rectangular"
                   data-theme="outline"
                   data-text="signin_with"
                   data-size="large"
                   data-logo_alignment="left">
              </div>
            </div>
          </>
        ) : step === 2 ? (
          <form onSubmit={handleAuthSubmit} className={styles.form}>
            <div className={styles.phoneDisplay}>
              <span>{phoneNumber}</span>
              <button type="button" onClick={() => setStep(1)}>Edit</button>
            </div>

            {isNewUser && (
              <>
                <div className={styles.inputGroup}>
                  <label>Name</label>
                  <input
                    type="text"
                    placeholder="Your Name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className={styles.inputGroup}>
                  <label>About (Optional)</label>
                  <input
                    type="text"
                    placeholder="Hey there! I am using Chat."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>
                <div className={styles.inputGroup}>
                  <label>Gender</label>
                  <div style={{ display: 'flex', gap: '16px', marginTop: '8px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                      <input
                        type="radio"
                        name="gender"
                        value="male"
                        checked={gender === 'male'}
                        onChange={(e) => setGender(e.target.value)}
                      />
                      Male
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                      <input
                        type="radio"
                        name="gender"
                        value="female"
                        checked={gender === 'female'}
                        onChange={(e) => setGender(e.target.value)}
                      />
                      Female
                    </label>
                  </div>
                </div>
              </>
            )}

            <div className={styles.inputGroup}>
              <label>Password</label>
              <input
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus={!isNewUser}
              />
            </div>

            <button type="submit" className={styles.primaryButton}>
              {isNewUser ? 'Sign Up' : 'Log In'}
            </button>
          </form>
        ) : step === 3 ? (
          <form onSubmit={handleGoogleRegisterSubmit} className={styles.form}>
            {googleProfile?.picture && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '8px' }}>
                <img
                  src={googleProfile.picture}
                  alt="Google Avatar"
                  style={{ width: '64px', height: '64px', borderRadius: '50%', border: '2px solid var(--accent-color)' }}
                />
                <span style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '8px', fontWeight: 500 }}>
                  {googleProfile.email}
                </span>
              </div>
            )}

            <div className={styles.inputGroup}>
              <label>Name</label>
              <input
                type="text"
                placeholder="Your Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
            </div>

            <div className={styles.inputGroup}>
              <label>Phone Number (Optional)</label>
              <input
                type="tel"
                placeholder="+1234567890"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
              />
            </div>

            <div className={styles.inputGroup}>
              <label>About</label>
              <input
                type="text"
                placeholder="Hey there! I am using Chat."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className={styles.inputGroup}>
              <label>Gender</label>
              <div style={{ display: 'flex', gap: '16px', marginTop: '8px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name="gender"
                    value="male"
                    checked={gender === 'male'}
                    onChange={(e) => setGender(e.target.value)}
                  />
                  Male
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name="gender"
                    value="female"
                    checked={gender === 'female'}
                    onChange={(e) => setGender(e.target.value)}
                  />
                  Female
                </label>
              </div>
            </div>

            <button type="submit" className={styles.primaryButton}>
              Complete & Join Chat
            </button>
            <button
              type="button"
              onClick={() => setStep(1)}
              style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '14px', marginTop: '4px' }}
            >
              Back to Login
            </button>
          </form>
        ) : null}
      </div>
    </div>
  );
};

export default LoginPage;
