import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { collection, query, where, onSnapshot, addDoc, serverTimestamp, orderBy, doc, setDoc, getDoc } from 'firebase/firestore';
import SearchFilter from './SearchFilter'; // Import the new component

function ChatSystem({ db, currentUser }) {
  const location = useLocation();
  const navigate = useNavigate();

  const initialSelectedUserId = location.state?.targetUserId;
  const initialMessageText = location.state?.initialMessageText;
  const initialReferencedItem = location.state?.initialReferencedItem;

  const [usersList, setUsersList] = useState([]);
  const [filteredUsersList, setFilteredUsersList] = useState([]);
  const [filters, setFilters] = useState({ name: '' });
  const [selectedUser, setSelectedUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessageText, setNewMessageText] = useState('');
  const [pendingReferencedItem, setPendingReferencedItem] = useState(null);

  const [loadingUsers, setLoadingUsers] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [error, setError] = useState('');

  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(scrollToBottom, [messages]);

  useEffect(() => {
    setLoadingUsers(true);
    setError('');
    const usersColRef = collection(db, "users");
    const q = query(usersColRef, where("email", "!=", currentUser.email));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedUsers = [];
      snapshot.forEach(doc => {
        fetchedUsers.push({ id: doc.id, ...doc.data() });
      });
      setUsersList(fetchedUsers);
      setLoadingUsers(false);
    }, (err) => {
      console.error("Error fetching users:", err);
      setError("Failed to load users list.");
      setLoadingUsers(false);
    });
    return () => unsubscribe();
  }, [db, currentUser.email]);

  // Handle filtering
  const handleFilterChange = (newFilters) => {
    setFilters(newFilters);
  };

  useEffect(() => {
    let result = usersList;
    if (filters.name) {
      const lowerName = filters.name.toLowerCase();
      result = result.filter(user =>
        (user.name && user.name.toLowerCase().includes(lowerName)) ||
        (user.email && user.email.toLowerCase().includes(lowerName))
      );
    }
    setFilteredUsersList(result);
  }, [usersList, filters]);
  
  const filterFields = [
    { name: 'name', label: 'Search Users', placeholder: 'Enter name or email...' }
  ];

  useEffect(() => {
    if (initialSelectedUserId && usersList.length > 0) {
      const userToSelect = usersList.find(user => user.id === initialSelectedUserId);
      if (userToSelect) {
        setSelectedUser(userToSelect);
        if (initialMessageText) {
          setNewMessageText(initialMessageText);
        }
        if (initialReferencedItem) {
          setPendingReferencedItem(initialReferencedItem);
        }
      } else {
        console.warn(`Initial user ID ${initialSelectedUserId} not found in users list.`);
      }
    } else if (!initialSelectedUserId) {
        setPendingReferencedItem(null);
        setNewMessageText('');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSelectedUserId, initialMessageText, initialReferencedItem, usersList]);

  const generateChatId = (uid1, uid2) => [uid1, uid2].sort().join('_');

  useEffect(() => {
    if (!selectedUser) {
      setMessages([]);
      return;
    }
    setLoadingMessages(true);
    setError('');
    const chatId = generateChatId(currentUser.uid, selectedUser.id);
    const messagesColRef = collection(db, "chats", chatId, "messages");
    const q_messages = query(messagesColRef, orderBy("timestamp", "asc"));

    const unsubscribeMessages = onSnapshot(q_messages, (snapshot) => {
      const fetchedMessages = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setMessages(fetchedMessages);
      setLoadingMessages(false);
    }, (err) => {
      console.error(`Error fetching messages for chat ${chatId}:`, err);
      setError("Failed to load messages.");
      setLoadingMessages(false);
    });
    return () => unsubscribeMessages();
  }, [db, currentUser.uid, selectedUser]);

  const handleUserSelect = (user) => {
    setSelectedUser(user);
    setNewMessageText(''); // Clear text input when changing user
    setPendingReferencedItem(null); // Clear any pending reference
    // Clear navigation state to avoid re-selecting
    navigate(location.pathname, { replace: true });
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if ((!newMessageText.trim() && !pendingReferencedItem) || !selectedUser) return;

    const chatId = generateChatId(currentUser.uid, selectedUser.id);
    const messagesColRef = collection(db, "chats", chatId, "messages");
    const chatDocRef = doc(db, "chats", chatId);

    const messageData = {
      senderId: currentUser.uid,
      receiverId: selectedUser.id,
      text: newMessageText.trim(),
      timestamp: serverTimestamp()
    };

    if (pendingReferencedItem) {
      messageData.referencedItem = { ...pendingReferencedItem };
      if (typeof messageData.referencedItem.price !== 'number' || isNaN(messageData.referencedItem.price)) {
        messageData.referencedItem.price = null;
      }
    }

    try {
      await addDoc(messagesColRef, messageData);

      const chatData = {
        participants: [currentUser.uid, selectedUser.id],
        participantNames: {
          [currentUser.uid]: currentUser.name,
          [selectedUser.id]: selectedUser.name
        },
        lastMessageText: newMessageText.trim() || (pendingReferencedItem ? `${pendingReferencedItem.itemName} (Item Reference)` : "Sent an item reference"),
        lastMessageSenderId: currentUser.uid,
        lastMessageTimestamp: serverTimestamp(),
        updatedAt: serverTimestamp()
      };
      await setDoc(chatDocRef, chatData, { merge: true });
      
      setNewMessageText('');
      setPendingReferencedItem(null);
    } catch (err) {
      console.error("Error sending message:", err);
      setError("Failed to send message.");
    }
  };

  const handleNavigateToReferencedItem = (item) => {
    if (!item) return;
    if (item.type === 'serviceRequest' && item.itemId) {
      navigate(`/app/service-request-details/${item.itemId}`);
    } else {
      console.warn("Cannot navigate to referenced item: insufficient data or unknown type", item);
    }
  };
  
  const renderReferencedItem = (item) => {
    if (!item) return null;
    return (
      <div
        className="card my-2 shadow-sm bg-body-secondary"
        style={{ maxWidth: '300px', cursor: 'pointer' }}
        onClick={() => handleNavigateToReferencedItem(item)}
      >
        {item.imageUrl && (
          <img src={item.imageUrl} className="card-img-top" alt={item.itemName || 'Referenced Item'} style={{ maxHeight: '150px', objectFit: 'contain', paddingTop:'5px' }} />
        )}
        <div className="card-body p-2">
          <h6 className="card-title mb-1 fs-sm">{item.itemName || 'Item Reference'}</h6>
          {item.price != null && <p className="card-text mb-0 fs-sm">Price/Quote: PHP {item.price.toLocaleString()}</p>}
          <small className="text-muted d-block fs-xs">Type: {item.type === 'serviceRequest' ? 'Service Request' : item.type}</small>
        </div>
      </div>
    );
  };


  if (loadingUsers) {
    return <div className="d-flex justify-content-center align-items-center" style={{ height: '80vh' }}><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading users...</span></div></div>;
  }

  return (
    <div className="card shadow-sm">
        <div className="row g-0">
            <div className="col-md-4 col-lg-3 border-end d-flex flex-column" style={{maxHeight: 'calc(100vh - 120px)'}}>
                <div className="p-3 border-bottom">
                    <h5 className="mb-0">Conversations</h5>
                </div>
                 <div className="p-3">
                    <SearchFilter fields={filterFields} onFilterChange={handleFilterChange} initialFilters={filters} />
                </div>
                {error && <div className="alert alert-danger mx-3">{error}</div>}
                <div className="flex-grow-1" style={{overflowY: 'auto'}}>
                    {filteredUsersList.length === 0 && !loadingUsers && <p className="text-muted p-3">No users found.</p>}
                    <div className="list-group list-group-flush">
                    {filteredUsersList.map(userItem => (
                        <a
                        href="#"
                        key={userItem.id}
                        className={`list-group-item list-group-item-action ${selectedUser?.id === userItem.id ? 'active' : ''}`}
                        onClick={(e) => { e.preventDefault(); handleUserSelect(userItem); }}
                        >
                        <div className="d-flex w-100 justify-content-between">
                            <h6 className="mb-1">{userItem.name}</h6>
                            <small className="text-muted">{userItem.role}</small>
                        </div>
                        <p className="mb-1 small">{userItem.email}</p>
                        </a>
                    ))}
                    </div>
                </div>
            </div>

            <div className="col-md-8 col-lg-9 d-flex flex-column" style={{maxHeight: 'calc(100vh - 120px)'}}>
            {selectedUser ? (
                <>
                <div className="p-3 border-bottom d-flex align-items-center">
                    <h5 className="mb-0">Chat with {selectedUser.name}</h5>
                </div>
                
                <div className="flex-grow-1 p-3" style={{ overflowY: 'auto', backgroundColor: 'var(--bs-gray-100)' }}>
                    {loadingMessages && <div className="text-center"><div className="spinner-border spinner-border-sm" role="status"><span className="visually-hidden">Loading messages...</span></div></div>}
                    {!loadingMessages && messages.length === 0 && <p className="text-center text-muted mt-5">No messages yet. Start the conversation!</p>}
                    
                    {pendingReferencedItem && !messages.find(m => m.referencedItem?.itemId === pendingReferencedItem.itemId && m.senderId === currentUser.uid) && (
                        <div className="mb-3 p-2 border rounded bg-body-tertiary d-inline-block">
                            <small className="text-muted d-block mb-1">Preparing to send with message:</small>
                            {renderReferencedItem(pendingReferencedItem)}
                        </div>
                    )}

                    {messages.map(msg => (
                    <div key={msg.id} className={`mb-3 d-flex flex-column ${msg.senderId === currentUser.uid ? 'align-items-end' : 'align-items-start'}`}>
                        <div
                        className={`p-2 px-3 rounded shadow-sm ${msg.senderId === currentUser.uid ? 'bg-primary text-white' : 'bg-body-secondary'}`}
                        style={{maxWidth: '75%'}}
                        >
                        {msg.referencedItem && renderReferencedItem(msg.referencedItem)}
                        {msg.text && <p className="mb-0" style={{whiteSpace: 'pre-wrap', wordBreak: 'break-word'}}>{msg.text}</p>}
                        {!msg.text && !msg.referencedItem && <p className="mb-0 fst-italic text-muted">[Empty Message]</p>}
                        </div>
                        <small className={`mt-1 ${msg.senderId === currentUser.uid ? 'text-end' : 'text-start'} text-muted`}>
                            {msg.timestamp?.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </small>
                    </div>
                    ))}
                    <div ref={messagesEndRef} />
                </div>
                
                <div className="p-3 border-top bg-body-tertiary">
                    <form onSubmit={handleSendMessage} className="d-flex">
                        <input
                        type="text"
                        className="form-control me-2"
                        value={newMessageText}
                        onChange={(e) => setNewMessageText(e.target.value)}
                        placeholder="Type a message..."
                        disabled={loadingMessages}
                        />
                        <button type="submit" className="btn btn-primary" disabled={loadingMessages || (!newMessageText.trim() && !pendingReferencedItem)}>
                            <i className="bi bi-send-fill"></i>
                        </button>
                    </form>
                </div>
                </>
            ) : (
                <div className="d-flex justify-content-center align-items-center h-100">
                <div className="text-center">
                    <i className="bi bi-chat-dots-fill" style={{fontSize: '4rem', color: 'var(--bs-gray-400)'}}></i>
                    <p className="text-muted fs-5 mt-3">Select a user to start chatting.</p>
                </div>
                </div>
            )}
            </div>
        </div>
    </div>
  );
}

export default ChatSystem;