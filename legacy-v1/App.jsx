import React, { useState, useEffect } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithPopup, GoogleAuthProvider, signOut } from 'firebase/auth';
import { getFirestore, collection, addDoc, doc, setDoc, getDoc, getDocs, updateDoc, query, where, arrayUnion } from 'firebase/firestore';
import './App.css';

// Firebase configuration - REPLACE WITH YOUR CONFIG
const firebaseConfig = {
  apiKey: "AIzaSyAitGf7hCyxjvCoRj_0kThsJjGHfv4fFm4",
  authDomain: "kringlescommand.firebaseapp.com",
  projectId: "kringlescommand",
  storageBucket: "kringlescommand.firebasestorage.app",
  messagingSenderId: "671297530500",
  appId: "1:671297530500:web:2d6ab40cfda515fdbbb0d1"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Generate a random 6-character code
function generateCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  
  // View states
  const [view, setView] = useState('home'); // 'home', 'create', 'join', 'exchange', 'my-exchanges'
  
  // Create exchange
  const [exchangeName, setExchangeName] = useState('');
  const [exchangePassword, setExchangePassword] = useState('');
  const [exchangeDate, setExchangeDate] = useState('');
  const [budgetMax, setBudgetMax] = useState('');
  
  // Join exchange
  const [joinCode, setJoinCode] = useState('');
  const [joinPassword, setJoinPassword] = useState('');
  const [participantName, setParticipantName] = useState('');
  
  // User's exchanges
  const [userExchanges, setUserExchanges] = useState([]);
  
  // Current exchange data
  const [currentExchange, setCurrentExchange] = useState(null);
  const [currentParticipant, setCurrentParticipant] = useState(null);
  const [commanders, setCommanders] = useState(['', '', '']);
  const [participants, setParticipants] = useState([]);
  const [assignment, setAssignment] = useState(null);
  const [cardImages, setCardImages] = useState({});
  
  // Commander autocomplete
  const [commanderSuggestions, setCommanderSuggestions] = useState([]);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1);
  const [searchTimeout, setSearchTimeout] = useState(null);
  
  // Admin
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [adminPasswordInput, setAdminPasswordInput] = useState('');

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      setUser(user);
      if (user) {
        // Check if user has exchange data in localStorage
        const storedExchangeId = localStorage.getItem('exchangeId');
        const storedParticipantId = localStorage.getItem('participantId');
        
        if (storedExchangeId && storedParticipantId) {
          await loadExchangeData(storedExchangeId, storedParticipantId);
        }
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const loadExchangeData = async (exchangeId, participantId) => {
    try {
      // Load exchange
      const exchangeDoc = await getDoc(doc(db, 'exchanges', exchangeId));
      if (exchangeDoc.exists()) {
        setCurrentExchange({ id: exchangeDoc.id, ...exchangeDoc.data() });
        
        // Load participant
        const participantDoc = await getDoc(doc(db, 'exchanges', exchangeId, 'participants', participantId));
        if (participantDoc.exists()) {
          const participantData = { id: participantDoc.id, ...participantDoc.data() };
          setCurrentParticipant(participantData);
          setCommanders(participantData.commanders || ['', '', '']);
          
          // Check for assignment
          if (participantData.assignedTo) {
            const assignedDoc = await getDoc(doc(db, 'exchanges', exchangeId, 'participants', participantData.assignedTo));
            if (assignedDoc.exists()) {
              setAssignment(assignedDoc.data());
              fetchCommanderImages(assignedDoc.data().commanders || []);
            }
          }
        }
        
        // Load all participants
        await loadParticipants(exchangeId);
        setView('exchange');
      }
    } catch (error) {
      console.error('Error loading exchange:', error);
    }
  };

  const loadParticipants = async (exchangeId) => {
    const participantsSnapshot = await getDocs(collection(db, 'exchanges', exchangeId, 'participants'));
    const participantsList = participantsSnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    setParticipants(participantsList);
  };

  const loadUserExchanges = async () => {
    if (!user) return;
    
    try {
      // Get all exchanges
      const exchangesSnapshot = await getDocs(collection(db, 'exchanges'));
      const userExchangesList = [];
      
      // For each exchange, check if user is a participant
      for (const exchangeDoc of exchangesSnapshot.docs) {
        const participantsSnapshot = await getDocs(
          collection(db, 'exchanges', exchangeDoc.id, 'participants')
        );
        
        const userParticipant = participantsSnapshot.docs.find(
          doc => doc.data().userId === user.uid
        );
        
        if (userParticipant) {
          userExchangesList.push({
            id: exchangeDoc.id,
            participantId: userParticipant.id,
            ...exchangeDoc.data()
          });
        }
      }
      
      setUserExchanges(userExchangesList);
    } catch (error) {
      console.error('Error loading user exchanges:', error);
    }
  };

  const fetchCommanderImages = async (commanderNames) => {
    const images = {};
    for (const commander of commanderNames) {
      if (commander) {
        try {
          const response = await fetch(`https://api.scryfall.com/cards/named?fuzzy=${encodeURIComponent(commander)}`);
          const data = await response.json();
          if (data.image_uris) {
            images[commander] = data.image_uris.normal;
          }
        } catch (error) {
          console.error('Error fetching card:', error);
        }
      }
    }
    setCardImages(images);
  };

  const searchCommanders = async (query) => {
    if (query.length < 2) {
      setCommanderSuggestions([]);
      return;
    }

    try {
      const response = await fetch(
        `https://api.scryfall.com/cards/autocomplete?q=${encodeURIComponent(query)}`
      );
      const data = await response.json();
      setCommanderSuggestions(data.data || []);
    } catch (error) {
      console.error('Error searching commanders:', error);
    }
  };

  const handleCommanderInput = (value, index) => {
    const newCmds = [...commanders];
    newCmds[index] = value;
    setCommanders(newCmds);
    setActiveSuggestionIndex(index); // Set active index to current input

    // Debounce the search
    if (searchTimeout) clearTimeout(searchTimeout);
    const timeout = setTimeout(() => {
      searchCommanders(value);
    }, 300);
    setSearchTimeout(timeout);
  };

  const selectSuggestion = (suggestion, index) => {
    const newCmds = [...commanders];
    newCmds[index] = suggestion;
    setCommanders(newCmds);
    setCommanderSuggestions([]);
    setActiveSuggestionIndex(-1);
  };

  const signInWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error('Error signing in with Google:', error);
      alert('Error signing in: ' + error.message);
    }
  };

  const createExchange = async (e) => {
    e.preventDefault();
    
    if (!user) {
      await signInWithGoogle();
      return; // Will retry after sign in
    }
    
    try {
      const code = generateCode();
      const exchangeRef = await addDoc(collection(db, 'exchanges'), {
        name: exchangeName,
        password: exchangePassword,
        code: code,
        date: exchangeDate,
        budgetMax: budgetMax,
        createdAt: new Date().toISOString(),
        creatorId: auth.currentUser.uid,
        randomized: false
      });
      
      alert(`Exchange created! Share this code: ${code}`);
      
      // Automatically join as creator
      const participantRef = await addDoc(collection(db, 'exchanges', exchangeRef.id, 'participants'), {
        name: user.displayName || 'Creator',
        userId: user.uid,
        commanders: ['', '', ''],
        joinedAt: new Date().toISOString(),
        assignedTo: null,
        isCreator: true
      });
      
      localStorage.setItem('exchangeId', exchangeRef.id);
      localStorage.setItem('participantId', participantRef.id);
      
      await loadExchangeData(exchangeRef.id, participantRef.id);
    } catch (error) {
      alert('Error creating exchange: ' + error.message);
    }
  };

  const joinExchange = async (e) => {
    e.preventDefault();
    
    if (!user) {
      await signInWithGoogle();
      return; // Will retry after sign in
    }
    
    try {
      // Find exchange by code
      const exchangesRef = collection(db, 'exchanges');
      const q = query(exchangesRef, where('code', '==', joinCode.toUpperCase()));
      const querySnapshot = await getDocs(q);
      
      if (querySnapshot.empty) {
        alert('Exchange not found! Check your code.');
        return;
      }
      
      const exchangeDoc = querySnapshot.docs[0];
      const exchangeData = exchangeDoc.data();
      
      // Check if user is already in this exchange
      const participantsSnapshot = await getDocs(
        collection(db, 'exchanges', exchangeDoc.id, 'participants')
      );
      const existingParticipant = participantsSnapshot.docs.find(
        doc => doc.data().userId === user.uid
      );
      
      if (existingParticipant) {
        // User already joined, just load the exchange
        localStorage.setItem('exchangeId', exchangeDoc.id);
        localStorage.setItem('participantId', existingParticipant.id);
        await loadExchangeData(exchangeDoc.id, existingParticipant.id);
        return;
      }
      
      // Add participant
      const participantRef = await addDoc(collection(db, 'exchanges', exchangeDoc.id, 'participants'), {
        name: participantName || user.displayName || 'Anonymous',
        userId: user.uid,
        commanders: ['', '', ''],
        joinedAt: new Date().toISOString(),
        assignedTo: null,
        isCreator: false
      });
      
      localStorage.setItem('exchangeId', exchangeDoc.id);
      localStorage.setItem('participantId', participantRef.id);
      
      await loadExchangeData(exchangeDoc.id, participantRef.id);
    } catch (error) {
      alert('Error joining exchange: ' + error.message);
    }
  };

  const updateCommanders = async () => {
    if (!currentExchange || !currentParticipant) return;
    
    try {
      await updateDoc(
        doc(db, 'exchanges', currentExchange.id, 'participants', currentParticipant.id),
        { commanders: commanders.filter(c => c.trim() !== '') }
      );
      
      alert('Commanders updated!');
      await loadExchangeData(currentExchange.id, currentParticipant.id);
    } catch (error) {
      alert('Error updating commanders: ' + error.message);
    }
  };

  const randomizeAssignments = async () => {
    if (!currentExchange || !currentParticipant) return;
    
    // Verify admin password
    if (exchangePassword !== currentExchange.password && adminPasswordInput !== currentExchange.password) {
      alert('Incorrect admin password!');
      return;
    }
    
    if (participants.length < 2) {
      alert('Need at least 2 participants!');
      return;
    }
    
    // Shuffle algorithm
    const shuffled = [...participants];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    
    // Assign each person to the next person in the shuffled array
    try {
      for (let i = 0; i < shuffled.length; i++) {
        const giver = shuffled[i];
        const receiver = shuffled[(i + 1) % shuffled.length];
        
        await updateDoc(
          doc(db, 'exchanges', currentExchange.id, 'participants', giver.id),
          { assignedTo: receiver.id }
        );
      }
      
      // Mark exchange as randomized
      await updateDoc(doc(db, 'exchanges', currentExchange.id), {
        randomized: true
      });
      
      alert('Assignments randomized successfully!');
      await loadExchangeData(currentExchange.id, currentParticipant.id);
    } catch (error) {
      alert('Error during randomization: ' + error.message);
    }
  };

  const leaveExchange = () => {
    localStorage.removeItem('exchangeId');
    localStorage.removeItem('participantId');
    setCurrentExchange(null);
    setCurrentParticipant(null);
    setAssignment(null);
    setParticipants([]);
    setView('home');
  };

  const copyInviteLink = () => {
    const link = `${window.location.origin}/?code=${currentExchange.code}`;
    navigator.clipboard.writeText(link);
    alert('Invite link copied to clipboard!');
  };

  // Parse URL for invite code
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    if (code) {
      setJoinCode(code);
      setView('join');
    }
  }, []);

  if (loading) {
    return <div className="loading">Loading...</div>;
  }

  // Home View
  if (view === 'home') {
    return (
      <div className="container">
        <div className="auth-card">
          <h1>🎄 MTG Secret Santa 🎁</h1>
          <p className="subtitle">Create or join a Commander exchange!</p>
          
          {!user ? (
            <>
              <p className="hint">Sign in to get started</p>
              <button onClick={signInWithGoogle} className="btn-google">
                <span className="google-icon">🔐</span> Sign in with Google
              </button>
            </>
          ) : (
            <>
              <p className="hint">Welcome, {user.displayName}!</p>
              <div className="button-group">
                <button onClick={() => setView('create')} className="btn-primary">
                  Create New Exchange
                </button>
                <button onClick={() => setView('join')} className="btn-secondary">
                  Join an Exchange
                </button>
                <button onClick={async () => {
                  await loadUserExchanges();
                  setView('my-exchanges');
                }} className="btn-secondary">
                  View My Exchanges
                </button>
                <button onClick={() => signOut(auth)} className="btn-logout">
                  Sign Out
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // Create Exchange View
  if (view === 'create') {
    return (
      <div className="container">
        <div className="auth-card">
          <h1>🎄 Create Exchange</h1>
          
          <form onSubmit={createExchange}>
            <input
              type="text"
              placeholder="Exchange Name (e.g., 'Family Christmas 2024')"
              value={exchangeName}
              onChange={(e) => setExchangeName(e.target.value)}
              required
            />
            
            <input
              type="password"
              placeholder="Admin Password (keep this secret!)"
              value={exchangePassword}
              onChange={(e) => setExchangePassword(e.target.value)}
              required
            />
            
            <input
              type="date"
              value={exchangeDate}
              onChange={(e) => setExchangeDate(e.target.value)}
              required
            />
            
            <input
              type="number"
              placeholder="Budget Max (e.g., 50)"
              value={budgetMax}
              onChange={(e) => setBudgetMax(e.target.value)}
              required
            />
            
            <button type="submit" className="btn-primary">
              Create Exchange
            </button>
          </form>
          
          <button onClick={() => setView('home')} className="btn-secondary">
            Back
          </button>
        </div>
      </div>
    );
  }

  // Join Exchange View
  if (view === 'join') {
    return (
      <div className="container">
        <div className="auth-card">
          <h1>🎁 Join Exchange</h1>
          
          {!user ? (
            <>
              <p className="hint">Please sign in first to join an exchange</p>
              <button onClick={signInWithGoogle} className="btn-google">
                <span className="google-icon">🔐</span> Sign in with Google
              </button>
            </>
          ) : (
            <form onSubmit={joinExchange}>
              <input
                type="text"
                placeholder="Exchange Code"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                maxLength={6}
                required
              />
              
              <input
                type="text"
                placeholder="Display Name (optional, uses your Google name)"
                value={participantName}
                onChange={(e) => setParticipantName(e.target.value)}
              />
              
              <button type="submit" className="btn-primary">
                Join Exchange
              </button>
            </form>
          )}
          
          <button onClick={() => setView('home')} className="btn-secondary">
            Back
          </button>
        </div>
      </div>
    );
  }

  // My Exchanges View
  if (view === 'my-exchanges') {
    return (
      <div className="container">
        <div className="auth-card">
          <h1>📋 My Exchanges</h1>
          
          {userExchanges.length === 0 ? (
            <p className="hint">You haven't joined any exchanges yet!</p>
          ) : (
            <div className="exchanges-list">
              {userExchanges.map(exchange => (
                <div 
                  key={exchange.id} 
                  className="exchange-item"
                  onClick={() => loadExchangeData(exchange.id, exchange.participantId)}
                >
                  <h3>{exchange.name}</h3>
                  <div className="exchange-details">
                    <span>📅 {new Date(exchange.date).toLocaleDateString()}</span>
                    <span>💰 ${exchange.budgetMax}</span>
                    <span>🔑 {exchange.code}</span>
                  </div>
                  {exchange.randomized && <span className="badge">✅ Assigned</span>}
                </div>
              ))}
            </div>
          )}
          
          <button onClick={() => setView('home')} className="btn-secondary">
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  // Exchange View
  return (
    <div className="container">
      <div className="main-card">
        <div className="header">
          <div>
            <h1>🎄 {currentExchange?.name}</h1>
            <p className="exchange-code">Code: <strong>{currentExchange?.code}</strong></p>
          </div>
          <div className="user-info">
            <span>👤 {currentParticipant?.name}</span>
            <button onClick={leaveExchange} className="btn-logout">Leave</button>
          </div>
        </div>

        <div className="exchange-info">
          <div className="info-item">
            <span className="label">Exchange Date:</span>
            <span className="value">{new Date(currentExchange?.date).toLocaleDateString()}</span>
          </div>
          <div className="info-item">
            <span className="label">Budget Max:</span>
            <span className="value">${currentExchange?.budgetMax}</span>
          </div>
          <div className="info-item">
            <span className="label">Participants:</span>
            <span className="value">{participants.length}</span>
          </div>
        </div>

        {currentParticipant?.isCreator && (
          <div className="invite-section">
            <h3>Invite Friends</h3>
            <div className="invite-code-box">
              <code>{window.location.origin}/?code={currentExchange?.code}</code>
              <button onClick={copyInviteLink} className="btn-copy">Copy Link</button>
            </div>
            <p className="hint">Share this link with your friends to join!</p>
          </div>
        )}

        <div className="section">
          <h2>Your Commander Wishlist</h2>
          <div className="commanders-input">
            {commanders.map((cmd, idx) => (
              <div key={idx} className="autocomplete-wrapper">
                <input
                  type="text"
                  placeholder={`Commander ${idx + 1}`}
                  value={cmd}
                  onChange={(e) => handleCommanderInput(e.target.value, idx)}
                  onFocus={() => {
                    if (cmd.length >= 2) searchCommanders(cmd);
                  }}
                  onBlur={() => {
                    // Delay to allow click on suggestion
                    setTimeout(() => setCommanderSuggestions([]), 200);
                  }}
                />
                {commanderSuggestions.length > 0 && activeSuggestionIndex === idx && (
                  <ul className="autocomplete-suggestions">
                    {commanderSuggestions.slice(0, 8).map((suggestion, i) => (
                      <li
                        key={i}
                        onClick={() => selectSuggestion(suggestion, idx)}
                        onMouseEnter={() => setActiveSuggestionIndex(idx)}
                      >
                        {suggestion}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
            <button onClick={updateCommanders} className="btn-primary">
              Update Wishlist
            </button>
          </div>
          <div className="current-wishlist">
            <strong>Current wishlist:</strong>
            <ul>
              {(currentParticipant?.commanders || []).map((cmd, idx) => (
                <li key={idx}>{cmd}</li>
              ))}
            </ul>
          </div>
        </div>

        {assignment && (
          <div className="section assignment">
            <h2>🎁 Your Secret Santa Assignment</h2>
            <div className="assignment-card">
              <h3>You're buying for: {assignment.name}</h3>
              <p className="budget-reminder">Budget: ${currentExchange?.budgetMax}</p>
              
              {assignment.commanders && assignment.commanders.length > 0 && (
                <>
                  <h4>Their Commander Wishlist:</h4>
                  <div className="commanders-grid">
                    {assignment.commanders.map((cmd, idx) => (
                      <div key={idx} className="commander-card">
                        <strong>{cmd}</strong>
                        {cardImages[cmd] && (
                          <img src={cardImages[cmd]} alt={cmd} />
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        <div className="section">
          <h2>Participants ({participants.length})</h2>
          <ul className="participants-list">
            {participants.map(p => (
              <li key={p.id}>
                {p.name} {p.assignedTo && '✅'}
              </li>
            ))}
          </ul>
        </div>

        {currentParticipant?.isCreator && (
          <div className="section admin-section">
            <h2>🔑 Admin Controls</h2>
            
            {!showAdminPassword && (
              <button 
                onClick={() => setShowAdminPassword(true)} 
                className="btn-secondary"
              >
                Show Admin Controls
              </button>
            )}
            
            {showAdminPassword && (
              <>
                <input
                  type="password"
                  placeholder="Enter Exchange Password"
                  value={adminPasswordInput}
                  onChange={(e) => setAdminPasswordInput(e.target.value)}
                />
                <button 
                  onClick={randomizeAssignments} 
                  className="btn-danger"
                  disabled={currentExchange?.randomized}
                >
                  {currentExchange?.randomized ? 'Already Randomized ✓' : 'Randomize Assignments'}
                </button>
                <p className="warning">
                  ⚠️ This will assign each person to buy for someone else. Only do this once everyone has joined!
                  {currentExchange?.randomized && ' Assignments have already been randomized.'}
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default App;