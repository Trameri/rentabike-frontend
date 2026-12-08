import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../services/api.js'

// Hub dello sviluppatore (solo Nicolò): bacheca con i link a tutte le aree
// riservate, alle pagine di test/debug e alle statistiche di sistema.
// La rotta è protetta in App.jsx con DeveloperRoute.
export default function Sviluppatore() {
  const [locations, setLocations] = useState([])
  const [stats, setStats] = useState(null)
  const [statsDisponibili, setStatsDisponibili] = useState(true)

  useEffect(() => {
    // Sedi per i link alle dashboard di location
    ;(async () => {
      try {
        const { data } = await api.get('/api/locations')
        setLocations(Array.isArray(data) ? data : [])
      } catch (e) {
        console.error('Errore caricamento sedi:', e)
      }
    })()
    // Statistiche superadmin (il backend le apre anche allo sviluppatore)
    ;(async () => {
      try {
        const { data } = await api.get('/api/reports/superadmin-stats')
        setStats(data)
      } catch (e) {
        // 403 o altro errore: la card mostra "Non disponibile"
        setStatsDisponibili(false)
      }
    })()
  }, [])

  const sezioni = [
    {
      titolo: '👥 Utenti e ruoli',
      voci: [
        { path: '/users', label: 'Gestione Utenti' },
        { path: '/user-credentials', label: 'Credenziali Utenti' }
      ]
    },
    {
      titolo: '🖥️ Sistema e diagnostica',
      voci: [
        { path: '/system-diagnostic', label: 'Diagnostica di Sistema' },
        { path: '/system-status', label: 'Stato Sistema' },
        { path: '/bike-roi-debug', label: 'Debug ROI' }
      ]
    },
    {
      titolo: '📊 Dati e report',
      voci: [
        { path: '/reports', label: 'Report' },
        { path: '/bike-roi-stats', label: 'ROI Bici' },
        { path: '/excel-export', label: 'Esporta Excel' },
        { path: '/daily-report', label: 'Report giornaliero' }
      ]
    },
    {
      titolo: '🏷️ Barcode e immagini',
      voci: [
        { path: '/barcodes', label: 'Gestione Barcode' },
        { path: '/barcode-test', label: 'Test Barcode' }
      ]
    },
    {
      titolo: '🧪 Test e debug',
      voci: [
        { path: '/contracts-test', label: 'Test Contratti' },
        { path: '/contracts-simple', label: 'Contratti Semplificati' },
        { path: '/contracts-optimized', label: 'Contratti Ottimizzati' },
        { path: '/bikes-optimized', label: 'Bici Ottimizzate' },
        { path: '/webcam-test', label: 'Test Webcam' },
        { path: '/webcam-test-optimized', label: 'Test Webcam Ottimizzato' },
        { path: '/logo-test', label: 'Test Logo' },
        { path: '/pricing-test', label: 'Test Prezzi' }
      ]
    }
  ]

  return (
    <div style={{ padding: '24px', maxWidth: '1200px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{
        background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
        borderRadius: '20px',
        padding: '32px',
        marginBottom: '32px',
        color: 'white'
      }}>
        <h1 style={{ margin: '0 0 8px 0', fontSize: '2.5rem', fontWeight: '800' }}>
          🛠️ Sviluppatore
        </h1>
        <p style={{ margin: 0, opacity: 0.9, fontSize: '18px' }}>
          Area riservata allo sviluppatore: utenti, sistema, report e pagine di test
        </p>
      </div>

      {/* Statistiche superadmin */}
      <div style={{
        background: 'white',
        borderRadius: '20px',
        padding: '32px',
        boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
        border: '1px solid #f1f5f9',
        marginBottom: '32px'
      }}>
        <h2 style={{
          margin: '0 0 24px 0',
          fontSize: '1.75rem',
          fontWeight: '700',
          color: '#1e293b'
        }}>
          📈 Statistiche superadmin
        </h2>
        {!statsDisponibili || !stats ? (
          <p style={{ margin: 0, color: '#64748b' }}>Non disponibile</p>
        ) : (
          <div>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '16px',
              marginBottom: '24px'
            }}>
              <div style={{ background: '#f8fafc', borderRadius: '12px', padding: '16px', textAlign: 'center' }}>
                <div style={{ fontSize: '24px', fontWeight: '700', color: '#059669' }}>
                  €{(stats.totals?.revenue ?? 0).toFixed(2)}
                </div>
                <div style={{ fontSize: '14px', color: '#64748b' }}>Ricavi totali</div>
              </div>
              <div style={{ background: '#f8fafc', borderRadius: '12px', padding: '16px', textAlign: 'center' }}>
                <div style={{ fontSize: '24px', fontWeight: '700', color: '#1e293b' }}>
                  {stats.totals?.closedContracts ?? 0}
                </div>
                <div style={{ fontSize: '14px', color: '#64748b' }}>Contratti chiusi</div>
              </div>
              <div style={{ background: '#f8fafc', borderRadius: '12px', padding: '16px', textAlign: 'center' }}>
                <div style={{ fontSize: '24px', fontWeight: '700', color: '#1e293b' }}>
                  {stats.totals?.activeContracts ?? 0}
                </div>
                <div style={{ fontSize: '14px', color: '#64748b' }}>Contratti attivi</div>
              </div>
              <div style={{ background: '#f8fafc', borderRadius: '12px', padding: '16px', textAlign: 'center' }}>
                <div style={{ fontSize: '24px', fontWeight: '700', color: '#1e293b' }}>
                  {stats.totals?.totalContracts ?? 0}
                </div>
                <div style={{ fontSize: '14px', color: '#64748b' }}>Contratti totali</div>
              </div>
            </div>
            <div style={{ display: 'grid', gap: '12px' }}>
              {(stats.locations || []).map((loc) => (
                <div key={loc.location?._id || loc.location?.name} style={{
                  background: '#f8fafc',
                  borderRadius: '12px',
                  padding: '16px 20px',
                  border: '1px solid #e2e8f0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '8px'
                }}>
                  <strong style={{ color: '#1e293b' }}>{loc.location?.name || 'Sede'}</strong>
                  <span style={{ fontSize: '14px', color: '#64748b' }}>
                    💰 €{(loc.revenue ?? 0).toFixed(2)}
                    {' • '}
                    ✅ {loc.closedContracts ?? 0} chiusi
                    {' • '}
                    🔄 {loc.activeContracts ?? 0} attivi
                    {' • '}
                    📋 {loc.totalContracts ?? 0} totali
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Sezioni di link */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
        gap: '24px'
      }}>
        {sezioni.map((sezione) => (
          <div key={sezione.titolo} style={{
            background: 'white',
            borderRadius: '20px',
            padding: '24px',
            boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
            border: '1px solid #f1f5f9'
          }}>
            <h2 style={{
              margin: '0 0 16px 0',
              fontSize: '1.25rem',
              fontWeight: '700',
              color: '#1e293b'
            }}>
              {sezione.titolo}
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {sezione.voci.map((voce) => (
                <Link
                  key={voce.path}
                  to={voce.path}
                  style={{
                    display: 'block',
                    padding: '10px 14px',
                    color: '#1d4ed8',
                    textDecoration: 'none',
                    borderRadius: '8px',
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    fontSize: '14px',
                    fontWeight: '500'
                  }}
                >
                  {voce.label}
                </Link>
              ))}
            </div>
          </div>
        ))}

        {/* Sedi */}
        <div style={{
          background: 'white',
          borderRadius: '20px',
          padding: '24px',
          boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
          border: '1px solid #f1f5f9'
        }}>
          <h2 style={{
            margin: '0 0 16px 0',
            fontSize: '1.25rem',
            fontWeight: '700',
            color: '#1e293b'
          }}>
            📍 Sedi
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {locations.length === 0 ? (
              <p style={{ margin: 0, color: '#64748b', fontSize: '14px' }}>Nessuna sede trovata</p>
            ) : (
              locations.map((loc) => (
                <Link
                  key={loc._id}
                  to={`/location-dashboard/${loc._id}`}
                  style={{
                    display: 'block',
                    padding: '10px 14px',
                    color: '#1d4ed8',
                    textDecoration: 'none',
                    borderRadius: '8px',
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    fontSize: '14px',
                    fontWeight: '500',
                    textTransform: 'capitalize'
                  }}
                >
                  {loc.name}
                </Link>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
