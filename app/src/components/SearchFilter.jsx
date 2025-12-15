import React, { useState, useEffect } from 'react';

function SearchFilter({ fields, onFilterChange, initialFilters = {} }) {
  const [filters, setFilters] = useState(initialFilters);

  useEffect(() => {
    // Sync with parent if initialFilters prop changes, useful for resetting from parent
    setFilters(initialFilters);
  }, [initialFilters]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFilters(prev => ({ ...prev, [name]: value }));
  };

  const handleApply = (e) => {
    e.preventDefault();
    onFilterChange(filters);
  };

  const handleReset = () => {
    const resetFilters = {};
    fields.forEach(field => {
        resetFilters[field.name] = '';
    });
    setFilters(resetFilters);
    onFilterChange(resetFilters);
  };

  return (
    <div className="card bg-body-tertiary mb-3">
      <div className="card-body">
        <form onSubmit={handleApply} className="SearchFilterForm">
          <div className="row g-2 align-items-end">
            {fields.map(field => (
              <div className="col-sm-12" key={field.name}>
                <label htmlFor={field.name} className="form-label visually-hidden">{field.label}</label>
                {field.type === 'select' ? (
                  <select
                    id={field.name}
                    name={field.name}
                    className="form-select"
                    value={filters[field.name] || ''}
                    onChange={handleChange}
                  >
                    <option value="">{field.placeholder || 'All'}</option>
                    {field.options.map(option => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                ) : (
                  <div className="input-group">
                     <span className="input-group-text"><i className="bi bi-search"></i></span>
                     <input
                        type={field.type || 'text'}
                        id={field.name}
                        name={field.name}
                        className="form-control"
                        value={filters[field.name] || ''}
                        onChange={handleChange}
                        placeholder={field.placeholder || ''}
                      />
                  </div>
                )}
              </div>
            ))}
            <div className="col-6">
              <button type="submit" className="btn btn-primary w-100"><i className="bi bi-funnel-fill me-2"></i>Filter</button>
            </div>
            <div className="col-6">
              <button type="button" className="btn btn-secondary w-100" onClick={handleReset}><i className="bi bi-arrow-counterclockwise me-2"></i>Reset</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export default SearchFilter;