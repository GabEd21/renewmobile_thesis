import React, { useState, useEffect } from 'react';
import { collection, getCountFromServer, query, where } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import UserManagement from './UserManagement';
import ContentModeration from './ContentModeration';
import TransactionOversight from './TransactionOversight';

function AdminDashboard({ currentUser }) {
  const [stats, setStats] = useState({ users: 0, customers: 0, merchants: 0, recyclers: 0, listingsAvailable: 0, listingsOnHold: 0, listingsSold: 0, activeTransactions: 0, escalatedDisputes: 0, pendingVerifications: 0, flaggedAccounts: 0 });
  const [loadingStats, setLoadingStats] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('users');
  const [flaggedUsers, setFlaggedUsers] = useState([]);
  const [loadingFlags, setLoadingFlags] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const usersCol = collection(db, 'users');
        const listingsCol = collection(db, 'deviceListings');
        const serviceRequestsCol = collection(db, 'serviceRequests');
        const disputesCol = collection(db, 'disputes');
        
        const terminalStatuses = ['completed', 'cancelled', 'rejected_by_merchant', 'customer_rejected_merchant_offer', 'merchant_rejected_counter_offer'];

        const [
          usersSnap, customersSnap, merchantsSnap, recyclersSnap,
          listingsAvailableSnap, listingsOnHoldSnap, listingsSoldSnap,
          activeTransactionsSnap, escalatedDisputesSnap, pendingVerificationsSnap,
          flaggedAccountsSnap
        ] = await Promise.all([
          getCountFromServer(query(usersCol)),
          getCountFromServer(query(usersCol, where('role', '==', 'customer'))),
          getCountFromServer(query(usersCol, where('role', '==', 'merchant'))),
          getCountFromServer(query(usersCol, where('role', '==', 'recycler'))),
          getCountFromServer(query(listingsCol, where('status', '==', 'available'))),
          getCountFromServer(query(listingsCol, where('status', '==', 'on_hold'))),
          getCountFromServer(query(listingsCol, where('status', '==', 'sold'))),
          getCountFromServer(query(serviceRequestsCol, where('status', 'not-in', terminalStatuses))),
          getCountFromServer(query(disputesCol, where('status', '==', 'escalated_to_admin'))),
          getCountFromServer(query(usersCol, where('role', '==', 'merchant'), where('verificationStatus', '==', 'pending'))),
          getCountFromServer(query(usersCol, where('isFlagged', '==', true)))
        ]);

        setStats({
          users: usersSnap.data().count,
          customers: customersSnap.data().count,
          merchants: merchantsSnap.data().count,
          recyclers: recyclersSnap.data().count,
          listingsAvailable: listingsAvailableSnap.data().count,
          listingsOnHold: listingsOnHoldSnap.data().count,
          listingsSold: listingsSoldSnap.data().count,
          activeTransactions: activeTransactionsSnap.data().count,
          escalatedDisputes: escalatedDisputesSnap.data().count,
          pendingVerifications: pendingVerificationsSnap.data().count,
          flaggedAccounts: flaggedAccountsSnap.data().count
        });

      } catch (err) {
        console.error('Error fetching admin stats:', err);
        setError('Could not load platform statistics.');
      } finally {
        setLoadingStats(false);
      }
    };
    fetchStats();
  }, []);

  useEffect(() => {
    const flaggedQuery = query(collection(db, 'users'), where('isFlagged', '==', true));
    const unsubscribe = onSnapshot(flaggedQuery, (snapshot) => {
        setFlaggedUsers(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
        setLoadingFlags(false);
    }, (err) => {
        console.error("Error fetching flagged users:", err);
        setError(prev => (prev ? prev + ' ' : '') + 'Could not load flagged users.');
        setLoadingFlags(false);
    });
    return () => unsubscribe();
  }, []);

  return (
    <div>
      <div className="d-flex justify-content-between flex-wrap flex-md-nowrap align-items-center pt-3 pb-2 mb-3 border-bottom">
        <h1 className="h2">Admin Dashboard</h1>
      </div>

      {/* Key Metrics */}
      {loadingStats ? <div className="text-center p-3"><div className="spinner-border text-primary" /></div> : error ? <div className="alert alert-danger">{error}</div> : (
        <div className="row g-4 mb-4">
          <div className="col-md-4">
            <div className="card text-center h-100">
              <div className="card-body">
                <i className="bi bi-people-fill text-primary" style={{ fontSize: '3rem' }}></i>
                <h5 className="card-title mt-2">Total Users</h5>
                <p className="card-text fs-1 fw-bold">{stats.users}</p>
                <small className="text-muted">C: {stats.customers} | M: {stats.merchants} | R: {stats.recyclers}</small>
              </div>
            </div>
          </div>
          <div className="col-md-4">
            <div className="card text-center h-100">
              <div className="card-body">
                <i className="bi bi-card-checklist text-warning" style={{ fontSize: '3rem' }}></i>
                <h5 className="card-title mt-2">Listings by Status</h5>
                <p className="card-text fs-1 fw-bold">{stats.listingsAvailable + stats.listingsOnHold + stats.listingsSold}</p>
                <small className="text-muted">Available: {stats.listingsAvailable} | On Hold: {stats.listingsOnHold} | Sold: {stats.listingsSold}</small>
              </div>
            </div>
          </div>
          <div className="col-md-4">
            <div className="card text-center h-100">
              <div className="card-body">
                <i className="bi bi-arrow-left-right text-success" style={{ fontSize: '3rem' }}></i>
                <h5 className="card-title mt-2">Active Transactions</h5>
                <p className="card-text fs-1 fw-bold">{stats.activeTransactions}</p>
                <small className="text-muted">Transactions not yet completed or cancelled.</small>
              </div>
            </div>
          </div>
          <div className="col-md-4">
            <div className="card text-center h-100 bg-info-subtle">
              <div className="card-body">
                <i className="bi bi-person-check-fill text-info" style={{ fontSize: '3rem' }}></i>
                <h5 className="card-title mt-2">Pending Verifications</h5>
                <p className="card-text fs-1 fw-bold">{stats.pendingVerifications}</p>
                <small className="text-muted">Merchants awaiting verification.</small>
              </div>
            </div>
          </div>
          <div className="col-md-4">
            <div className="card text-center h-100 bg-danger-subtle">
              <div className="card-body">
                <i className="bi bi-shield-exclamation text-danger" style={{ fontSize: '3rem' }}></i>
                <h5 className="card-title mt-2">Escalated Disputes</h5>
                <p className="card-text fs-1 fw-bold">{stats.escalatedDisputes}</p>
                <small className="text-muted">Disputes requiring admin action.</small>
              </div>
            </div>
          </div>
           <div className="col-md-4">
            <div className="card text-center h-100 bg-warning-subtle">
              <div className="card-body">
                <i className="bi bi-flag-fill text-warning" style={{ fontSize: '3rem' }}></i>
                <h5 className="card-title mt-2">Flagged Accounts</h5>
                <p className="card-text fs-1 fw-bold">{stats.flaggedAccounts}</p>
                <small className="text-muted">Accounts breaching platform thresholds.</small>
              </div>
            </div>
          </div>
        </div>
      )}
      
      <div className="card">
        <div className="card-header">
           <ul className="nav nav-tabs card-header-tabs">
            <li className="nav-item">
              <button className={`nav-link ${activeTab === 'users' ? 'active' : ''}`} onClick={() => setActiveTab('users')}>
                <i className="bi bi-person-gear me-2"></i>User Management
              </button>
            </li>
            <li className="nav-item">
              <button className={`nav-link ${activeTab === 'content' ? 'active' : ''}`} onClick={() => setActiveTab('content')}>
                <i className="bi bi-journal-richtext me-2"></i>Content Moderation
              </button>
            </li>
            <li className="nav-item">
              <button className={`nav-link ${activeTab === 'transactions' ? 'active' : ''}`} onClick={() => setActiveTab('transactions')}>
                <i className="bi bi-hourglass-split me-2"></i>Transaction Oversight
              </button>
            </li>
             <li className="nav-item">
              <button className={`nav-link ${activeTab === 'health' ? 'active' : ''}`} onClick={() => setActiveTab('health')}>
                <i className="bi bi-heart-pulse me-2"></i>User Health
                {flaggedUsers.length > 0 && <span className="badge rounded-pill bg-danger ms-2">{flaggedUsers.length}</span>}
              </button>
            </li>
          </ul>
        </div>
        <div className="card-body">
          {activeTab === 'users' && <UserManagement currentUser={currentUser} />}
          {activeTab === 'content' && <ContentModeration currentUser={currentUser} />}
          {activeTab === 'transactions' && <TransactionOversight currentUser={currentUser} />}
          {activeTab === 'health' && (
            <div>
              <h5>Flagged User Accounts</h5>
              <p className="text-muted">These users have been automatically flagged for breaching platform thresholds (e.g., high dispute rates, low offer acceptance) and may require manual review.</p>
              {loadingFlags ? <div className="text-center p-3"><div className="spinner-border text-primary" /></div> : flaggedUsers.length === 0 ? <div className="alert alert-success">No users are currently flagged.</div> : (
                <div className="table-responsive">
                  <table className="table table-striped table-hover table-sm">
                    <thead>
                      <tr>
                        <th>User</th>
                        <th>Role</th>
                        <th>Reason for Flag</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {flaggedUsers.map(user => (
                        <tr key={user.id}>
                          <td>{user.name} <br/><small className="text-muted">{user.email}</small></td>
                          <td className="text-capitalize">{user.role}</td>
                          <td>
                            {/* This is a placeholder; a real implementation would store the reason */}
                            {user.disputeRate > 0.15 && <span className="badge bg-danger me-1">High Dispute Rate</span>}
                            {user.offerAcceptanceRate < 0.05 && <span className="badge bg-warning text-dark me-1">Low Offer Acceptance</span>}
                          </td>
                          <td>
                            <button className="btn btn-sm btn-outline-primary" onClick={() => setActiveTab('users')}>Go to User Mgmt</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default AdminDashboard;