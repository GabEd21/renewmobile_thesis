import React from 'react';

const c2bSteps = [
    { key: 'pending_customer_review', name: 'Offer Sent' },
    { key: 'customer_accepted_merchant_offer', name: 'Offer Accepted' },
    { keys: ['logistics_arranged_by_customer', 'device_shipped_by_customer'], name: 'Logistics Arranged' },
    { key: 'device_verified_by_merchant', name: 'Device Verified' },
    { key: 'payment_proof_uploaded_by_merchant', name: 'Payment Sent' },
    { key: 'completed', name: 'Transaction Complete' },
];

const b2cSteps = [
    { key: 'pending_payment', name: 'Order Placed' },
    { key: 'payment_proof_uploaded_by_customer', name: 'Payment Submitted' },
    { key: 'payment_verified_by_merchant', name: 'Payment Verified' },
    { keys: ['shipped', 'ready_for_pickup'], name: 'Item Shipped / Ready' },
    { key: 'received_by_customer', name: 'Item Received' },
    { key: 'completed', name: 'Transaction Complete' },
];

const fixPhoneSteps = [
    { key: 'pending_merchant_review', name: 'Request Sent' },
    { key: 'quote_provided', name: 'Quote Provided' },
    { key: 'quote_accepted_by_customer', name: 'Quote Accepted' },
    { key: 'payment_proof_uploaded_by_customer', name: 'Payment Submitted' },
    { key: 'payment_verified_by_merchant', name: 'Payment Verified' },
    { key: 'in_progress_by_merchant', name: 'Repair in Progress' },
    { key: 'completed_by_merchant', name: 'Repair Complete' },
    { key: 'completed', name: 'Transaction Complete' },
];

const disposalSteps = [
    { key: 'deal_accepted', name: 'Deal Accepted' },
    { keys: ['logistics_arranged_by_merchant', 'lot_shipped_by_merchant'], name: 'Logistics Arranged' },
    { key: 'lot_verified_by_recycler', name: 'Lot Verified' },
    { key: 'payment_proof_uploaded_by_recycler', name: 'Payment Sent' },
    { key: 'completed', name: 'Transaction Complete' },
];


const getStepsForRequest = (requestType) => {
    if (requestType === 'merchant_device_purchase_offer') return c2bSteps;
    if (requestType === 'b2c_purchase_request') return b2cSteps;
    if (requestType === 'disposal_lot') return disposalSteps;
    if (requestType?.startsWith('fix_')) return fixPhoneSteps;
    return [];
};

function TransactionTimeline({ status, requestType }) {
    const steps = getStepsForRequest(requestType);
    if (steps.length === 0) {
        return null;
    }

    const activeStepIndex = steps.findIndex(s => s.key === status || (s.keys && s.keys.includes(status)));
    const isCompleted = status === 'completed';
    const isRejected = status?.includes('rejected') || status?.includes('cancelled');

    if (isRejected) {
        return (
            <div className="alert alert-danger">
                This transaction was cancelled or rejected.
            </div>
        );
    }
    
    const progressPercentage = isCompleted ? 100 : activeStepIndex >= 0 ? (activeStepIndex / (steps.length - 1)) * 100 : 0;

    return (
        <div className="mb-5">
            <h5 className="mb-4">Transaction Progress</h5>
            <div className="position-relative">
                {/* Progress Bar Background */}
                <div className="progress" style={{ height: '4px', position: 'absolute', top: '15px', left: 0, right: 0, zIndex: 1 }}>
                    <div className="progress-bar bg-success" role="progressbar" style={{ width: `${progressPercentage}%`}} aria-valuenow={progressPercentage} aria-valuemin="0" aria-valuemax="100"></div>
                </div>

                {/* Steps */}
                <div className="d-flex justify-content-between position-relative" style={{ zIndex: 2 }}>
                    {steps.map((step, index) => {
                        const isStepActiveOrPassed = isCompleted || (activeStepIndex !== -1 && index <= activeStepIndex);
                        const isCurrentStep = activeStepIndex === index;

                        let stepClass = 'bg-secondary';
                        if (isStepActiveOrPassed) stepClass = 'bg-success';
                        if (isCurrentStep) stepClass = 'bg-primary';

                        return (
                            <div key={step.key || step.keys.join('_')} className="text-center" style={{width: '120px'}}>
                                <div
                                    className={`d-flex align-items-center justify-content-center mx-auto ${stepClass} rounded-circle shadow-sm`}
                                    style={{ width: '35px', height: '35px', border: '3px solid var(--bs-body-bg)' }}
                                >
                                    <span className="text-white fw-bold">{index + 1}</span>
                                </div>
                                <p className={`mt-2 mb-0 small ${!isStepActiveOrPassed ? 'text-muted' : 'fw-semibold'}`}>{step.name}</p>
                            </div>
                        );
                    })}
                </div>
            </div>
            <hr className="mt-4"/>
        </div>
    );
}

export default TransactionTimeline;