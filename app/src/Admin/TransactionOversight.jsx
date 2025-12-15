import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from '../firebaseConfig';

function TransactionOversight({ currentUser }) {
  const navigate = useNavigate();
  const [activeSubTab, setActiveSubTab] = useState('ongoing');
  const [transactions, setTransactions] = useState([]);
  const [disputes, setDisputes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    let activeError = '';

    const terminalStatuses = ['completed', 'cancelled', 'rejected_by_merchant', 'customer_rejected_merchant_offer', 'merchant_rejected_counter_offer'];
    const transactionsQuery = query(collection(db, 'serviceRequests'), where('status', 'not-in', terminalStatuses), orderBy('updatedAt', 'desc'));
    
    const unsubTransactions = onSnapshot(transactionsQuery, (snapshot) => {
      setTransactions(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (err) => {
      console.error(err);
      activeError += ' Failed to load ongoing transactions.';
    });

    const disputesQuery = query(collection(db, 'disputes'), orderBy('createdAt', 'desc'));
    const unsubDisputes = onSnapshot(disputesQuery, (snapshot) => {
      setDisputes(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
      setError(activeError);
    }, (err) => {
      console.error(err);
      activeError += ' Failed to load disputes.';
      setLoading(false);
      setError(activeError);
    });

    return () => {
      unsubTransactions();
      unsubDisputes();
    };
  }, []);

  const getStatusBadge = (status) => {
    let badgeClass = 'secondary';
    if (status?.includes('pending') || status?.includes('review') || status?.includes('progress')) badgeClass = 'warning';
    else if (status?.includes('accepted') || status?.includes('verified') || status?.includes('shipped')) badgeClass = 'primary';
    else if (status?.includes('escalated')) badgeClass = 'danger';
    return <span className={`badge bg-${badgeClass}`}>{status?.replace(/_/g, ' ')}</span>;
  };

  if (loading) return <div className="text-center p-5"><div className="spinner-border text-primary" /></div>;
  if (error) return <div className="alert alert-danger">{error}</div>;

  return (
    <div>
      <ul className="nav nav-tabs mb-3">
        <li className="nav-item">
          <button className={`nav-link ${activeSubTab === 'ongoing' ? 'active' : ''}`} onClick={() => setActiveSubTab('ongoing')}>Ongoing Transactions ({transactions.length})</button>
        </li>
        <li className="nav-item">
          <button className={`nav-link ${activeSubTab === 'disputes' ? 'active' : ''}`} onClick={() => setActiveSubTab('disputes')}>Disputes ({disputes.length})</button>
        </li>
      </ul>

      {activeSubTab === 'ongoing' && (
        <div className="table-responsive">
          <table className="table table-striped table-hover table-sm">
            <thead>
              <tr>
                <th>Transaction ID</th>
                <th>Parties</th>
                <th>Status</th>
                <th>Last Updated</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map(tx => (
                <tr key={tx.id}>
                  <td><small className="font-monospace">{tx.id}</small></td>
                  <td>{tx.customerName} / {tx.merchantName}</td>
                  <td>{getStatusBadge(tx.status)}</td>
                  <td>{tx.updatedAt?.toDate().toLocaleString()}</td>
                  <td><button className="btn btn-sm btn-outline-primary" onClick={() => navigate(`/app/service-request-details/${tx.id}`)}>View</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeSubTab === 'disputes' && (
        <div className="table-responsive">
          <table className="table table-striped table-hover table-sm">
            <thead>
              <tr>
                <th>Dispute ID</th>
                <th>Parties</th>
                <th>Reason</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {disputes.map(d => (
                <tr key={d.id} className={d.status === 'escalated_to_admin' ? 'table-warning' : ''}>
                  <td><small className="font-monospace">{d.id}</small></td>
                  <td>{d.customerName} / {d.merchantName}</td>
                  <td>{d.reason}</td>
                  <td>{getStatusBadge(d.status)}</td>
                  <td><button className="btn btn-sm btn-primary" onClick={() => navigate(`/app/dispute/${d.id}`)}>View Dispute</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default TransactionOversight;