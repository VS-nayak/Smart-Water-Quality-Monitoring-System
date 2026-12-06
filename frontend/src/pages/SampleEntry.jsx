import React, { useRef, useState } from 'react';
import api from '../api';

const initialForm = () => ({
  timestamp: new Date().toISOString().slice(0, 16),
  location: '',
  latitude: '',
  longitude: '',
  ph: '',
  hardness: '',
  solids: '',
  chloramines: '',
  sulfate: '',
  conductivity: '',
  organic_carbon: '',
  trihalomethanes: '',
  turbidity: '',
  sampleNotes: ''
});

const parameters = [
  ['ph', 'pH'], ['hardness', 'Hardness (mg/L)'], ['solids', 'TDS (mg/L)'],
  ['chloramines', 'Chloramines (mg/L)'], ['sulfate', 'Sulfate (mg/L)'],
  ['conductivity', 'Conductivity (µS/cm)'], ['organic_carbon', 'Organic Carbon (ppm)'],
  ['trihalomethanes', 'Trihalomethanes (µg/L)'], ['turbidity', 'Turbidity (NTU)']
];

export default function SampleEntry() {
  const [form, setForm] = useState(initialForm);
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);

  const update = (key, value) => setForm(current => ({ ...current, [key]: value }));

  const choosePhoto = (event) => {
    const file = event.target.files?.[0];
    setError('');
    setMessage('');
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please select a JPG, PNG or WEBP image.');
      event.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Photo must be 5 MB or smaller.');
      event.target.value = '';
      return;
    }
    setPhoto(file);
    setPreview(URL.createObjectURL(file));
  };

  const getPhotoData = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read the selected photo.'));
    reader.readAsDataURL(file);
  });

  const submit = async (event) => {
    event.preventDefault();
    setMessage('');
    setError('');
    setSaving(true);
    try {
      const body = { ...form, timestamp: new Date(form.timestamp).toISOString() };
      for (const [key] of parameters) {
        if (body[key] === '') delete body[key];
        else body[key] = Number(body[key]);
      }
      if (photo) body.photoData = await getPhotoData(photo);
      await api.post('/data/sample', body);
      setMessage('Water sample saved successfully.');
      setForm(initialForm());
      setPhoto(null);
      setPreview('');
      if (fileRef.current) fileRef.current.value = '';
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Unable to save the sample.');
    } finally {
      setSaving(false);
    }
  };


  return (
    <div className="sample-page">
      <div className="card">
        <h3>New Water Sample</h3>
        <p className="muted sample-intro">
          Enter readings from a field or laboratory test. You can use your phone camera
          to attach a photo of the sample. The photo does not measure water quality.
        </p>
        <form onSubmit={submit}>
          <div className="sample-section-title">Sample details</div>
          <div className="grid grid-4">
            <label>Sample date and time
              <input type="datetime-local" value={form.timestamp}
                onChange={e => update('timestamp', e.target.value)} required />
            </label>
            <label>Location / Sample point
              <input value={form.location} onChange={e => update('location', e.target.value)}
                placeholder="e.g. Lake / Ward / Village" required />
            </label>
            <label>Latitude
              <input type="number" step="any" min="-90" max="90" value={form.latitude}
                onChange={e => update('latitude', e.target.value)} placeholder="17.9689" required />
            </label>
            <label>Longitude
              <input type="number" step="any" min="-180" max="180" value={form.longitude}
                onChange={e => update('longitude', e.target.value)} placeholder="79.5941" required />
            </label>
          </div>

          <div className="sample-section-title">Water quality readings</div>
          <div className="grid grid-4">
            {parameters.map(([key, label]) => (
              <label key={key}>{label}
                <input type="number" min="0" step="any" value={form[key]}
                  onChange={e => update(key, e.target.value)} placeholder="Enter tested value" />
              </label>
            ))}
          </div>

          <div className="sample-section-title">Sample photo</div>
          <div className="sample-camera-panel">
            <input
              ref={fileRef}
              className="sample-file-input"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              onChange={choosePhoto}
              aria-label="Capture or choose sample photo"
            />
            <div className="sample-camera-actions">
              <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
                Open Camera / Choose Photo
              </button>
              {photo && <button type="button" className="btn btn-secondary"
                onClick={() => { setPhoto(null); setPreview(''); if (fileRef.current) fileRef.current.value = ''; }}>
                Remove photo
              </button>}
            </div>
            <p className="muted">On a phone, this normally offers the rear camera. JPG, PNG or WEBP · maximum 5 MB.</p>
            {preview && <img className="sample-preview" src={preview} alt="Selected water sample preview" />}
          </div>

          <label className="sample-notes">Notes
            <textarea rows="3" maxLength="1000" value={form.sampleNotes}
              onChange={e => update('sampleNotes', e.target.value)}
              placeholder="Optional observations about the sample..." />
          </label>

          {message && <p className="sample-success" role="status">{message}</p>}
          {error && <p className="sample-error" role="alert">{error}</p>}
          <button className="btn sample-submit" type="submit" disabled={saving}>
            {saving ? 'Saving sample...' : 'Save Water Sample'}
          </button>
        </form>
      </div>
    </div>
  );
}
