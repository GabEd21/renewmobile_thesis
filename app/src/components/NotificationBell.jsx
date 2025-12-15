import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, onSnapshot, orderBy, doc, updateDoc, limit } from 'firebase/firestore';
import { db } from '../firebaseConfig';

function NotificationBell({ currentUser }) {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!currentUser?.uid) return;

    const notificationsQuery = query(
      collection(db, "notifications"),
      where("userId", "==", currentUser.uid),
      orderBy("timestamp", "desc"),
      limit(20) // Limit to recent notifications
    );

    const unsubscribe = onSnapshot(notificationsQuery, (snapshot) => {
      const fetchedNotifications = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setNotifications(fetchedNotifications);
      const unread = fetchedNotifications.filter(n => !n.isRead).length;
      setUnreadCount(unread);
    }, (err) => {
      console.error("Error fetching notifications:", err);
    });

    return () => unsubscribe();
  }, [currentUser?.uid]);

  const handleNotificationClick = async (notification) => {
    setIsOpen(false);
    if (!notification.isRead) {
      const notifDocRef = doc(db, "notifications", notification.id);
      try {
        await updateDoc(notifDocRef, { isRead: true });
      } catch (err) {
        console.error("Error marking notification as read:", err);
      }
    }
    if (notification.link) {
      navigate(notification.link);
    }
  };

  const handleMarkAllAsRead = async () => {
      const unreadNotifications = notifications.filter(n => !n.isRead);
      if (unreadNotifications.length === 0) return;
      
      try {
          await Promise.all(unreadNotifications.map(n => {
              const notifDocRef = doc(db, "notifications", n.id);
              return updateDoc(notifDocRef, { isRead: true });
          }));
      } catch (err) {
          console.error("Error marking all as read:", err);
      }
  };


  return (
    <div className="nav-item dropdown">
      <button
        className="btn btn-outline-secondary position-relative"
        type="button"
        id="notificationDropdown"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
      >
        <i className="bi bi-bell"></i>
        {unreadCount > 0 && (
          <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger">
            {unreadCount > 9 ? '9+' : unreadCount}
            <span className="visually-hidden">unread messages</span>
          </span>
        )}
      </button>
      <ul className={`dropdown-menu dropdown-menu-end ${isOpen ? 'show' : ''}`} aria-labelledby="notificationDropdown" style={{width: '350px', maxHeight: '400px', overflowY: 'auto'}}>
        <li className="d-flex justify-content-between align-items-center px-3 py-2">
            <h6 className="dropdown-header p-0">Notifications</h6>
            {unreadCount > 0 && <button className="btn btn-link btn-sm p-0" onClick={handleMarkAllAsRead}>Mark all as read</button>}
        </li>
        <li><hr className="dropdown-divider my-0" /></li>
        {notifications.length === 0 ? (
          <li><p className="dropdown-item text-muted text-center my-2">No notifications yet.</p></li>
        ) : (
          notifications.map(notification => (
            <li key={notification.id}>
              <a
                className={`dropdown-item ${!notification.isRead ? 'fw-bold' : ''}`}
                href="#"
                onClick={(e) => { e.preventDefault(); handleNotificationClick(notification); }}
                style={{whiteSpace: 'normal'}}
              >
                <p className="mb-1">{notification.message}</p>
                <small className="text-muted">
                  {notification.timestamp?.toDate().toLocaleString()}
                </small>
              </a>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

export default NotificationBell;