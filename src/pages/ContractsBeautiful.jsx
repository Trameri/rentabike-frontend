import { useEffect, useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../services/api.js'
import { calculateItemPrice } from '../utils/contractCalculations.js'
import dateUtils from '../utils/dateUtils.js'
import DocumentCapture from '../Components/DocumentCapture.jsx'

import MobileBarcodeScanner from '../Components/MobileBarcodeScanner.jsx'
import BikeSwapper from '../Components/BikeSwapper.jsx'
import BikeReturn from '../Components/BikeReturn.jsx'
import ContractClosure from '../Components/ContractClosure.jsx'
import ContractManagement from '../Components/ContractManagement.jsx'
import QuickBikeSwap from '../Components/QuickBikeSwap.jsx'
import LocationLogo from '../Components/LocationLogo.jsx'
import { useNotifications } from '../Components/NotificationSystem.jsx'
import { jwtDecode } from 'jwt-decode'
import { canWrite, canEditPrices } from '../utils/permissions.js'
import { loadActiveContracts, isItemAvailableForDates } from '../utils/availabilityCheck.js'

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function normalizeProductName(value) {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase()
}

export default function ContractsBeautiful(){
  const { showSuccess } = useNotifications()
  const [items, setItems] = useState([])
  const [customer, setCustomer] = useState({ name:'', phone:'', idFrontUrl:'', idBackUrl:'' })
  const [notes, setNotes] = useState('')
  const [status, setStatus] = useState('in-use')
  const [insuranceFlat, setIns] = useState(0)
  const [user, setUser] = useState(null)
  // Il superadmin è solo visualizzatore: non può creare contratti, ma può modificare i prezzi
  const puoScrivere = canWrite(user?.role)
  const puoModificarePrezzi = canEditPrices(user?.role)
  const [loading, setLoading] = useState(false)
  const [showBackDocument, setShowBackDocument] = useState(false)
  const [enlargedPhoto, setEnlargedPhoto] = useState(null)
  
  // Stati per i nuovi componenti
  const [selectedContract, setSelectedContract] = useState(null)
  const [showBikeSwapper, setShowBikeSwapper] = useState(false)
  const [showBikeReturn, setShowBikeReturn] = useState(false)
  const [showContractClosure, setShowContractClosure] = useState(false)
  const [showContractManagement, setShowContractManagement] = useState(false)
  const [showQuickSwap, setShowQuickSwap] = useState(false)
  const [startDate, setStartDate] = useState(dateUtils.toInputDateTime(new Date()))
  const [endDate, setEndDate] = useState('')
  const [reservationDate, setReservationDate] = useState('')
  const [calculatedPrice, setCalculatedPrice] = useState(null)
  
  // Stati per modifica prezzi
  const [editingPrices, setEditingPrices] = useState({})
  
  const [isReservation, setIsReservation] = useState(false)
  const [quickBarcode, setQuickBarcode] = useState('')
  const [contracts, setContracts] = useState([])
  const audioCtxRef = useRef(null)

  const playBeep = () => {
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)()
      }
      const ctx = audioCtxRef.current
      if (ctx.state === 'suspended') ctx.resume()
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.frequency.value = 1200
      osc.type = 'sine'
      gain.gain.setValueAtTime(0.4, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2)
      osc.start(ctx.currentTime)
      osc.stop(ctx.currentTime + 0.2)
    } catch (e) {
      console.error('Audio non supportato', e)
    }
  }

  useEffect(()=>{
    const token = localStorage.getItem('token')
    if(token) {
      try {
        const decoded = jwtDecode(token)
        setUser(decoded)
      } catch(e) {
        console.error('Errore decodifica token:', e)
      }
    }
  }, [])

  const loadContracts = async () => {
    try {
      const data = await loadActiveContracts();
      setContracts(data);
    } catch (error) {
      console.error('Errore caricamento contratti:', error);
    }
  }
  useEffect(()=>{ loadContracts() }, [])

  const handleBarcodeScanned = async (barcode) => {
    setLoading(true)
    try {
      const query = escapeRegex(barcode.trim())
      const [bikesResponse, accessoriesResponse] = await Promise.all([
        api.get('/api/bikes', { params: { q: query } }),
        api.get('/api/accessories', { params: { q: query } })
      ])
      const products = [
        ...bikesResponse.data.map(product => ({ ...product, kind: 'bike' })),
        ...accessoriesResponse.data.map(product => ({ ...product, kind: 'accessory' }))
      ]
      const normalizedQuery = barcode.trim().toLocaleLowerCase()
      const barcodeMatches = products.filter(product =>
        product.barcode?.toLocaleLowerCase() === normalizedQuery
      )
      const matches = barcodeMatches.length
        ? barcodeMatches
        : products.filter(product =>
            product.name && normalizeProductName(product.name) === normalizeProductName(barcode)
          )

      if (matches.length === 0) {
        alert('❌ Nessun prodotto trovato con questo codice o nome')
        return
      }
      if (matches.length > 1) {
        alert('❌ Nome prodotto non univoco: correggi il testo e riprova')
        return
      }

      const product = matches[0]
      if (product.status !== 'available') {
        alert(`❌ Prodotto non disponibile (stato: ${product.status})`)
        return
      }

      const exists = items.some(item => item.id === product._id && item.kind === product.kind)
      if (exists) {
        alert('⚠️ Prodotto già aggiunto al contratto')
        return
      }

      const contractStart = isReservation && reservationDate ? `${reservationDate}T00:00:00.000Z` : startDate
      const contractEnd = isReservation && reservationDate ? `${reservationDate}T23:59:59.000Z` : endDate
      if (!isItemAvailableForDates(product._id, product.kind, contractStart, contractEnd, contracts)) {
        alert('❌ Prodotto non disponibile nelle date selezionate')
        return
      }

      setItems(prev => [...prev, {
        kind: product.kind,
        id: product._id,
        name: product.name,
        barcode: product.barcode,
        priceHourly: product.priceHourly,
        priceDaily: product.priceDaily,
        originalPriceHourly: product.priceHourly,
        originalPriceDaily: product.priceDaily,
        photo: product.photoUrl,
        insurance: false,
        insuranceFlat: 0
      }])
      playBeep()
    } catch (error) {
      console.error('Errore nella ricerca del prodotto:', error)
      alert(`❌ Errore nella ricerca del prodotto: ${error.response?.data?.error || error.message}`)
    } finally {
      setLoading(false)
    }
  }

  const handleQuickBarcodeInput = (e) => {
    const value = e.target.value
    if (value.endsWith('*')) {
      const cleanBarcode = value.slice(0, -1).trim()
      if (cleanBarcode) {
        playBeep()
        setLoading(true)
        setTimeout(() => {
          handleBarcodeScanned(cleanBarcode)
          setQuickBarcode('')
        }, 50)
      }
      return
    }
    setQuickBarcode(value)
  }

  const handleQuickBarcodeSubmit = (e) => {
    e.preventDefault()
    if (quickBarcode.trim()) {
      handleBarcodeScanned(quickBarcode.trim())
      setQuickBarcode('')
    }
  }

// Funzione per creare contratto aggiornata
  async function createContract(){
    try {
      if (!customer.name.trim() || !customer.phone.trim()) {
        alert('❌ Inserisci nome e telefono del cliente')
        return
      }
      if (!customer.idFrontUrl) {
        alert('❌ Acquisisci il fronte del documento')
        return
      }
      if (items.length === 0) {
        alert('❌ Aggiungi almeno un articolo al contratto')
        return
      }
      if (isReservation) {
        if (!reservationDate) {
          alert('❌ Inserisci la data di prenotazione')
          return
        }
      }

      // Calcola assicurazione totale dalle singole bici
      const totalInsurance = items.reduce((sum, item) => {
        return sum + (item.insurance ? 5 : 0);
      }, 0);
      
      let baseRental = 0;
      if (items.length > 0 && startDate && endDate) {
        const start = new Date(startDate);
        const end = new Date(endDate);
        
        items.forEach(item => {
          const itemPrice = calculateItemPrice(
            parseFloat(item.priceHourly) || 0,
            parseFloat(item.priceDaily) || 0,
            start,
            end
          );
          baseRental += itemPrice;
        });
      }
      
      const contractTotal = baseRental + totalInsurance + (insuranceFlat || 0);
      
      let payloadStartAt = startDate ? new Date(startDate).toISOString() : null
      let payloadEndAt = endDate ? new Date(endDate).toISOString() : null
      
      if (isReservation && reservationDate) {
        payloadStartAt = `${reservationDate}T00:00:00.000Z`
        payloadEndAt = `${reservationDate}T23:59:59.000Z`
      }
      
      const payload = {
        customer, 
        items: items.map(it => ({ 
          ...it, 
          insurance: it.insurance || false, 
          insuranceFlat: it.insurance ? (it.insuranceFlat || 5) : 0 
        })),
        notes, 
        status: isReservation ? 'reserved' : 'in-use', 
        startAt: payloadStartAt,
        endAt: payloadEndAt,
        ...(isReservation && reservationDate ? { reservationDate } : {}),
        calculatedPrice: calculatedPrice,
        totalInsurance: totalInsurance,
        contractTotal: contractTotal,
        isReservation: isReservation
      }
      
      console.log('📤 PAYLOAD CONTRATTO:', JSON.stringify(payload, null, 2))
      const { data } = await api.post('/api/contracts', payload)
      console.log('📥 RISPOSTA CONTRATTO:', JSON.stringify(data, null, 2))
      if (isReservation && !(data.startAt || data.reservationDate)) {
        console.warn('⚠️ Prenotazione creata ma senza data di inizio salvata dal backend')
      }
      
      const statusMessage = isReservation ? 'prenotato' : 'creato'
      showSuccess(`Contratto ${statusMessage} con successo!`, { duration: 4000 })

      // Reset form
      setItems([]); 
      setCustomer({ name:'', phone:'', idFrontUrl:'', idBackUrl:'' }); 
      setNotes(''); 
      setStatus('in-use'); 
      setStartDate(dateUtils.toInputDateTime(new Date())); 
      setEndDate(''); 
      setReservationDate('');
      setCalculatedPrice(null);
      setIsReservation(false);
      
    } catch (error) {
      console.error('Errore creazione contratto:', error);
      alert('❌ Errore nella creazione del contratto: ' + (error.response?.data?.error || error.message));
    }
  }

  // Funzione per attivare un contratto prenotato
  const activateReservedContract = async (contractId) => {
    try {
      await api.put(`/api/contracts/${contractId}`, { 
        status: 'in-use',
        actualStartAt: new Date().toISOString()
      });
      alert('✅ Contratto attivato con successo!');
      // Ricarica la pagina o aggiorna i dati
      window.location.reload();
    } catch (error) {
      console.error('Errore attivazione contratto:', error);
      alert('❌ Errore nell\'attivazione del contratto: ' + (error.response?.data?.error || error.message));
    }
  }

  // Funzioni per gestire la modifica dei prezzi
  const togglePriceEdit = (index) => {
    setEditingPrices(prev => ({
      ...prev,
      [index]: !prev[index]
    }))
  }

  const updateItemPrice = (index, field, value) => {
    const numValue = parseFloat(value) || 0
    setItems(prev => prev.map((item, idx) => 
      idx === index ? { ...item, [field]: numValue } : item
    ))
  }

  // Gestione eventi per i modali
  const handleSwapComplete = () => {
    setShowBikeSwapper(false);
    setSelectedContract(null);
    // Ricarica i dati per vedere le modifiche
    window.location.reload();
  };

  const removeItem = (index) => {
    setItems(prev => prev.filter((_, i) => i !== index))
  }

  const handleDocumentCapture = (imageData, type) => {
    setCustomer(prev => ({
      ...prev,
      [type === 'front' ? 'idFrontUrl' : 'idBackUrl']: imageData
    }))
  }



  return (
    <div className="contract-page" style={{
      height: 'calc(100dvh - 72px)',
      minHeight: 0,
      boxSizing: 'border-box',
      padding: '12px 16px',
      maxWidth: '1800px',
      margin: '0 auto',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden'
    }}>
      {/* Header */}
      <div style={{
        background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
        borderRadius: '12px',
        padding: '10px 16px',
        marginBottom: '10px',
        color: 'white',
        position: 'relative',
        overflow: 'hidden'
      }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          position: 'relative',
          zIndex: 2
        }}>
          <div style={{
            background: 'rgba(255, 255, 255, 0.15)',
            borderRadius: '50%',
            padding: '6px',
            backdropFilter: 'blur(10px)'
          }}>
            <LocationLogo 
              locationName={user?.location?.name || user?.username} 
              size="small"
            />
          </div>
          <div>
            <h1 style={{
              margin: 0,
              fontSize: '1.25rem',
              fontWeight: '800'
            }}>
              📋 Nuovo Contratto
            </h1>
            <p style={{ margin: 0, opacity: 0.9, fontSize: '13px' }}>
              Crea un nuovo contratto di noleggio
            </p>
          </div>
        </div>
      </div>

      <div className="contract-workspace" style={{
        flex: 1,
        minHeight: 0,
        display: 'grid',
        gridTemplateColumns: 'minmax(240px, 0.9fr) minmax(300px, 1.2fr) minmax(240px, 0.9fr)',
        gap: '12px',
        overflow: 'hidden'
      }}>
        {/* Colonna Sinistra */}
        <div style={{
          gridColumn: '1',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          minWidth: 0,
          minHeight: 0,
          overflowY: 'auto'
        }}>
          
          {/* Step 1: Dati Cliente */}
          <div style={{
            background: 'white',
            borderRadius: '16px',
            padding: '14px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.05)',
            border: '1px solid #e5e7eb'
          }}>
            <h3 style={{
              margin: '0 0 10px 0',
              color: '#1e293b',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '1rem',
              fontWeight: '700'
            }}>
              👤 Dati Cliente
            </h3>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div>
                <label style={{
                  display: 'block',
                  marginBottom: '4px',
                  fontWeight: '600',
                  color: '#374151'
                }}>
                  Nome e Cognome *
                </label>
                <input
                  type="text"
                  value={customer.name}
                  onChange={e => setCustomer(prev => ({...prev, name: e.target.value}))}
                  placeholder="Mario Rossi"
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    border: '2px solid #e5e7eb',
                    borderRadius: '12px',
                    fontSize: '16px',
                    boxSizing: 'border-box',
                    transition: 'border-color 0.2s ease'
                  }}
                  onFocus={(e) => e.target.style.borderColor = '#3b82f6'}
                  onBlur={(e) => e.target.style.borderColor = '#e5e7eb'}
                />
              </div>
              
              <div>
                <label style={{
                  display: 'block',
                  marginBottom: '4px',
                  fontWeight: '600',
                  color: '#374151'
                }}>
                  Telefono *
                </label>
                <input
                  type="tel"
                  value={customer.phone}
                  onChange={e => setCustomer(prev => ({...prev, phone: e.target.value}))}
                  placeholder="+39 123 456 7890"
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    border: '2px solid #e5e7eb',
                    borderRadius: '12px',
                    fontSize: '16px',
                    boxSizing: 'border-box',
                    transition: 'border-color 0.2s ease'
                  }}
                  onFocus={(e) => e.target.style.borderColor = '#3b82f6'}
                  onBlur={(e) => e.target.style.borderColor = '#e5e7eb'}
                />
              </div>
            </div>
          </div>

          {/* Step 2: Documenti */}
            <div style={{
              background: 'white',
              borderRadius: '16px',
              padding: '14px',
              boxShadow: '0 4px 12px rgba(0,0,0,0.05)',
              border: '1px solid #e5e7eb'
            }}>
              <h3 style={{
                margin: '0 0 10px 0',
                color: '#1e293b',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '1rem',
                fontWeight: '700'
              }}>
                📷 Documenti di Identità
              </h3>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <DocumentCapture
                  onCapture={(imageData) => handleDocumentCapture(imageData, 'front')}
                  imageData={customer.idFrontUrl}
                  label="Documento Fronte"
                  type="front"
                />
                
                <button
                  type="button"
                  onClick={() => setShowBackDocument(open => !open)}
                  aria-expanded={showBackDocument}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                    background: '#f8fafc',
                    color: '#334155',
                    textAlign: 'left',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  {showBackDocument ? '▾' : '▸'} Documento Retro (Opzionale)
                  {customer.idBackUrl ? ' · acquisito' : ''}
                </button>
                {showBackDocument && (
                  <DocumentCapture
                    onCapture={(imageData) => handleDocumentCapture(imageData, 'back')}
                    imageData={customer.idBackUrl}
                    label="Documento Retro (Opzionale)"
                    type="back"
                  />
                )}
              </div>
            </div>
        </div>

        {/* Colonna Destra */}
        <div style={{ display: 'contents' }}>
          
          {/* Step 3: Scanner e Articoli */}
            <div style={{
              gridColumn: '2',
              minWidth: 0,
              minHeight: 0,
              overflowY: 'auto',
              background: 'white',
              borderRadius: '16px',
              padding: '14px',
              boxShadow: '0 4px 12px rgba(0,0,0,0.05)',
              border: '1px solid #e5e7eb'
            }}>
              <h3 style={{
                margin: '0 0 10px 0',
                color: '#1e293b',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '1rem',
                fontWeight: '700'
              }}>
                🚲 Scansiona Articoli
              </h3>
              
              {/* Inserimento rapido barcode */}
              <form className="quick-barcode-form" onSubmit={handleQuickBarcodeSubmit} style={{
                display: 'flex',
                gap: '12px',
                alignItems: 'center',
                marginTop: '16px'
              }}>
                <input
                  type="text"
                  value={quickBarcode}
                  onChange={handleQuickBarcodeInput}
                  placeholder="🔫 Scansiona il barcode oppure digita il nome del prodotto"
                  style={{
                    flex: 1,
                    padding: '12px 16px',
                    border: '2px solid #d1d5db',
                    borderRadius: '8px',
                    fontSize: '16px',
                    fontFamily: 'monospace',
                    background: 'white',
                    transition: 'all 0.3s ease'
                  }}
                />
                <div className="quick-barcode-actions">
                  <MobileBarcodeScanner
                    disabled={loading}
                    onScan={handleBarcodeScanned}
                  />
                  <button
                    type="submit"
                    disabled={!quickBarcode.trim() || loading}
                    style={{
                      minHeight: '46px',
                      padding: '10px 18px',
                      background: quickBarcode.trim() && !loading
                        ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)'
                        : '#d1d5db',
                      color: 'white',
                      border: 'none',
                      borderRadius: '8px',
                      cursor: quickBarcode.trim() && !loading ? 'pointer' : 'not-allowed',
                      fontSize: '14px',
                      fontWeight: '600',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {loading ? '⏳ Ricerca...' : '➕ Aggiungi'}
                  </button>
                </div>
              </form>

              {/* Lista articoli */}
              {items.length > 0 && (
                <div style={{ marginTop: '20px' }}>
                  <h4 style={{ margin: '0 0 12px 0', color: '#374151' }}>
                    Articoli Aggiunti ({items.length})
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {items.map((item, index) => (
                      <div key={index} style={{
                        padding: '8px',
                        background: '#f8fafc',
                        borderRadius: '10px',
                        border: '1px solid #e2e8f0'
                      }}>
                        <div style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px'
                        }}>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: '700', fontSize: 15, color: '#374151', overflowWrap: 'anywhere' }}>
                              {item.kind === 'bike' ? '🚲' : '🎒'} {item.name}
                            </div>
                            
                            {/* Prezzi - modificabili */}
                            <div style={{ marginTop: 5 }}>
                              {editingPrices[index] ? (
                                <div style={{
                                  display: 'flex',
                                  gap: '8px',
                                  alignItems: 'center',
                                  flexWrap: 'wrap'
                                }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                    <span style={{ fontSize: '12px', color: '#6b7280' }}>€</span>
                                    <input
                                      type="number"
                                      step="0.01"
                                      value={item.priceHourly}
                                      onChange={(e) => updateItemPrice(index, 'priceHourly', e.target.value)}
                                      style={{
                                        width: '60px',
                                        padding: '4px 6px',
                                        border: '1px solid #d1d5db',
                                        borderRadius: '4px',
                                        fontSize: '12px'
                                      }}
                                    />
                                    <span style={{ fontSize: '12px', color: '#6b7280' }}>/h</span>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                    <span style={{ fontSize: '12px', color: '#6b7280' }}>€</span>
                                    <input
                                      type="number"
                                      step="0.01"
                                      value={item.priceDaily}
                                      onChange={(e) => updateItemPrice(index, 'priceDaily', e.target.value)}
                                      style={{
                                        width: '60px',
                                        padding: '4px 6px',
                                        border: '1px solid #d1d5db',
                                        borderRadius: '4px',
                                        fontSize: '12px'
                                      }}
                                    />
                                    <span style={{ fontSize: '12px', color: '#6b7280' }}>/giorno</span>
                                  </div>
                                  <button
                                    disabled={!puoModificarePrezzi}

                                    onClick={() => togglePriceEdit(index)}
                                    style={{
                                      background: '#10b981',
                                      color: 'white',
                                      border: 'none',
                                      borderRadius: '4px',
                                      padding: '4px 8px',
                                      fontSize: '10px',
                                      cursor: 'pointer'
                                    }}
                                  >
                                    ✓
                                  </button>
                                </div>
                              ) : (
                                <div style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '8px'
                                }}>
                                  <span style={{ 
                                    fontSize: 12, 
                                    color: (item.priceHourly !== item.originalPriceHourly || item.priceDaily !== item.originalPriceDaily) ? '#dc2626' : '#059669',
                                    fontWeight: (item.priceHourly !== item.originalPriceHourly || item.priceDaily !== item.originalPriceDaily) ? '600' : 'normal'
                                  }}>
                                    €{item.priceHourly}/h • €{item.priceDaily}/giorno
                                    {(item.priceHourly !== item.originalPriceHourly || item.priceDaily !== item.originalPriceDaily) && (
                                      <span style={{ fontSize: '10px', marginLeft: '4px' }}>📝</span>
                                    )}
                                  </span>
                                  <button
                                    disabled={!puoModificarePrezzi}

                                    onClick={() => togglePriceEdit(index)}
                                    style={{
                                      background: (item.priceHourly !== item.originalPriceHourly || item.priceDaily !== item.originalPriceDaily) ? '#dc2626' : '#f59e0b',
                                      color: 'white',
                                      border: 'none',
                                      borderRadius: '4px',
                                      padding: '2px 6px',
                                      fontSize: '10px',
                                      cursor: 'pointer'
                                    }}
                                  >
                                    ✏️
                                  </button>
                                </div>
                              )}
                            </div>
                            
                            {/* Assicurazione individuale solo per bici */}
                            {item.kind === 'bike' && (
                              <div style={{
                                marginTop: 5
                              }}>
                                <label style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 5,
                                  fontSize: 11,
                                  fontWeight: 600,
                                  color: '#9a3412',
                                  cursor: 'pointer'
                                }}>
                                  <input
                                    type="checkbox"
                                    checked={item.insurance || false}
                                    onChange={(e) => {
                                      setItems(prev => prev.map((prevItem, prevIndex) => 
                                        prevIndex === index 
                                          ? { ...prevItem, insurance: e.target.checked, insuranceFlat: e.target.checked ? 5 : 0 }
                                          : prevItem
                                      ));
                                    }}
                                    style={{ margin: 0 }}
                                  />
                                  🛡️ Assicurazione (+€5.00)
                                </label>
                              </div>
                            )}
                          </div>
                          {item.photo && (
                            <button
                              type="button"
                              onClick={() => setEnlargedPhoto({ src: item.photo, name: item.name })}
                              aria-label={`Ingrandisci foto ${item.name}`}
                              style={{
                                width: '52px',
                                height: '52px',
                                flexShrink: 0,
                                padding: 0,
                                overflow: 'hidden',
                                border: '1px solid #cbd5e1',
                                borderRadius: '7px',
                                background: '#fff',
                                cursor: 'zoom-in'
                              }}
                            >
                              <img
                                src={item.photo}
                                alt={`Foto ${item.name}`}
                                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                              />
                            </button>
                          )}
                          <button
                            onClick={() => removeItem(index)}
                            style={{
                              background: '#ef4444',
                              color: 'white',
                              border: 'none',
                              borderRadius: '4px',
                              padding: '4px 8px',
                              cursor: 'pointer',
                              fontSize: '12px',
                              marginLeft: 8
                            }}
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                  
                  {/* Riepilogo assicurazioni */}
                  {items.filter(item => item.insurance).length > 0 && (
                    <div style={{
                      marginTop: 16,
                      padding: 12,
                      background: '#fff7ed',
                      border: '1px solid #fed7aa',
                      borderRadius: 8
                    }}>
                      <strong>🛡️ Riepilogo Assicurazioni:</strong> {items.filter(item => item.insurance).length} bici assicurate
                      <div style={{ fontSize: 12, color: '#ea580c', marginTop: 4 }}>
                         Totale assicurazione: €{items.reduce((sum, item) => sum + (item.insurance ? 5 : 0), 0).toFixed(2)}
                      </div>
                    </div>
                  )}
                </div>
              )}

            </div>

          {/* Step 4: Finalizza */}
            <div style={{
              gridColumn: '3',
              minWidth: 0,
              minHeight: 0,
              overflowY: 'auto',
              background: 'white',
              borderRadius: '16px',
              padding: '14px',
              boxShadow: '0 4px 12px rgba(0,0,0,0.05)',
              border: '1px solid #10b981'
            }}>
              <h3 style={{
                margin: '0 0 10px 0',
                color: '#1e293b',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '1rem',
                fontWeight: '700'
              }}>
                ✅ Finalizza Contratto
              </h3>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <label style={{
                    display: 'block',
                    marginBottom: '8px',
                    fontWeight: '600',
                    color: '#374151'
                  }}>
                    Note (opzionale)
                  </label>
                  <textarea
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    placeholder="Note aggiuntive..."
                    rows={3}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      border: '2px solid #e5e7eb',
                      borderRadius: '12px',
                      fontSize: '16px',
                      boxSizing: 'border-box',
                      resize: 'vertical'
                    }}
                  />
                </div>

                {/* Selettore Tipo Contratto */}
                <div style={{
                  background: 'white',
                  borderRadius: '12px',
                  padding: '16px',
                  border: '2px solid #e5e7eb',
                  marginBottom: '16px'
                }}>
                  <label style={{
                    display: 'block',
                    marginBottom: '10px',
                    fontWeight: '600',
                    color: '#374151',
                    fontSize: '14px'
                  }}>
                    📋 Tipo di Contratto
                  </label>
                  <div className="contract-type-options" style={{ display: 'flex', gap: '12px' }}>
                      <button
                        type="button"
                        onClick={() => {
                          setIsReservation(false)
                           setStartDate(dateUtils.toInputDateTime(new Date()))
                          setEndDate('')
                          setReservationDate('')
                        }}
                        style={{
                          flex: 1,
                          padding: '12px',
                          background: !isReservation ? 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)' : '#f3f4f6',
                          color: !isReservation ? 'white' : '#374151',
                          border: 'none',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          fontSize: '14px',
                          fontWeight: '600',
                          transition: 'all 0.2s ease'
                        }}
                      >
                        🚴 Noleggio Immediato
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsReservation(true)
                          setStartDate('')
                          setEndDate('')
                        }}
                        style={{
                          flex: 1,
                          padding: '12px',
                          background: isReservation ? 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)' : '#f3f4f6',
                          color: isReservation ? 'white' : '#374151',
                          border: 'none',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          fontSize: '14px',
                          fontWeight: '600',
                          transition: 'all 0.2s ease'
                        }}
                      >
                        📅 Prenotazione Futura
                      </button>
                  </div>

                  {isReservation && (
                    <div style={{
                      padding: '16px',
                      background: '#fef3c7',
                      borderRadius: '10px',
                      border: '1px solid #fcd34d'
                    }}>
                      <label style={{
                        display: 'block',
                        marginBottom: '8px',
                        fontWeight: '600',
                        color: '#92400e',
                        fontSize: '14px'
                      }}>
                        📅 Data Prenotazione *
                      </label>
                      <input
                        type="date"
                        value={reservationDate}
                        onChange={(e) => setReservationDate(e.target.value)}
                        required={isReservation}
                        min={new Date().toISOString().slice(0, 10)}
                        style={{
                          width: '100%',
                          padding: '12px',
                          border: '2px solid #fcd34d',
                          borderRadius: '8px',
                          fontSize: '16px',
                          boxSizing: 'border-box',
                          background: 'white'
                        }}
                      />
                      <div style={{
                        marginTop: '8px',
                        fontSize: '12px',
                        color: '#92400e',
                        opacity: 0.8
                      }}>
                        Il contratto sarà visibile solo nella data selezionata
                      </div>
                    </div>
                  )}
                </div>

                <button
                  onClick={createContract}
                  disabled={loading || !puoScrivere}
                  style={{
                    background: loading ? '#9ca3af' : 
                      'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                    color: 'white',
                    border: 'none',
                    padding: '16px 24px',
                    borderRadius: '12px',
                    fontSize: '18px',
                    fontWeight: '700',
                    cursor: loading ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '12px'
                  }}
                >
                  {loading ? (
                    <>
                      <div style={{
                        width: '20px',
                        height: '20px',
                        border: '2px solid rgba(255,255,255,0.3)',
                        borderTop: '2px solid white',
                        borderRadius: '50%',
                        animation: 'spin 1s linear infinite'
                      }}></div>
                      Creazione...
                    </>
                  ) : (
                    <>
                      🎉 Crea Contratto
                    </>
                  )}
                </button>
              </div>
            </div>
        </div>
      </div>

      {/* Modal per sostituzione bici */}
      {showBikeSwapper && selectedContract && (
        <BikeSwapper
          contract={selectedContract}
          onSwapComplete={handleSwapComplete}
          onClose={() => setShowBikeSwapper(false)}
        />
      )}

      {/* Modal per gestione rientri */}
      {showBikeReturn && (
        <BikeReturn
          onReturnComplete={() => {
            setShowBikeReturn(false);
            // Ricarica dati se necessario
          }}
          onClose={() => setShowBikeReturn(false)}
        />
      )}

      {/* Modal per chiusura contratto */}
      {showContractClosure && selectedContract && (
        <ContractClosure
          contract={selectedContract}
          onComplete={() => {
            setShowContractClosure(false);
            setSelectedContract(null);
            // Ricarica dati se necessario
          }}
          onClose={() => setShowContractClosure(false)}
        />
      )}

      {/* Modal per sostituzione rapida */}
      {showQuickSwap && (
        <QuickBikeSwap
          onSwapComplete={() => {
            setShowQuickSwap(false);
            // Ricarica dati se necessario
          }}
          onClose={() => setShowQuickSwap(false)}
        />
      )}

      {/* Modal per gestione contratto admin */}
      {showContractManagement && selectedContract && (
        <ContractManagement
          contract={selectedContract}
          onUpdate={(updatedContract) => {
            setSelectedContract(updatedContract);
            setShowContractManagement(false);
            // Ricarica dati se necessario
          }}
          onClose={() => setShowContractManagement(false)}
        />
      )}

      {enlargedPhoto && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Foto ${enlargedPhoto.name}`}
          onClick={() => setEnlargedPhoto(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 2100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            background: 'rgba(15,23,42,0.85)',
            cursor: 'zoom-out'
          }}
        >
          <button
            type="button"
            onClick={() => setEnlargedPhoto(null)}
            aria-label="Chiudi foto"
            style={{
              position: 'fixed',
              top: '16px',
              right: '20px',
              border: 0,
              background: 'transparent',
              color: 'white',
              fontSize: '32px',
              cursor: 'pointer'
            }}
          >×</button>
          <img
            src={enlargedPhoto.src}
            alt={`Foto ${enlargedPhoto.name}`}
            onClick={event => event.stopPropagation()}
            style={{
              maxWidth: 'min(100%, 1200px)',
              maxHeight: '88dvh',
              objectFit: 'contain',
              borderRadius: '10px',
              boxShadow: '0 12px 48px rgba(0,0,0,0.4)',
              cursor: 'default'
            }}
          />
        </div>,
        document.body
      )}

      <style>{`
        @media (max-width: 900px) {
          .contract-page {
            height: auto !important;
            min-height: calc(100dvh - 72px);
            overflow: visible !important;
          }
          .contract-workspace {
            display: flex !important;
            flex-direction: column;
            overflow: visible !important;
          }
          .contract-workspace > div {
            grid-column: auto !important;
            overflow: visible !important;
          }
        }
        @media (max-width: 640px) {
          .contract-page {
            padding: 8px !important;
          }
          .contract-workspace {
            gap: 8px !important;
          }
          .contract-workspace > div {
            padding: 12px !important;
          }
          .quick-barcode-form {
            flex-direction: column;
            align-items: stretch !important;
            gap: 8px !important;
          }
          .quick-barcode-form input,
          .quick-barcode-form > button {
            width: 100%;
          }
          .quick-barcode-actions {
            display: flex;
            width: 100%;
            gap: 8px;
          }
          .quick-barcode-actions > * {
            flex: 1;
            min-width: 0;
          }
          .quick-barcode-actions button {
            width: 100%;
            min-height: 46px;
            padding: 10px 8px !important;
          }
          .contract-type-options {
            flex-wrap: wrap;
          }
          .contract-type-options button {
            flex: 1 1 140px;
            min-height: 44px;
          }
        }
        @media (min-width: 641px) {
          .quick-barcode-actions {
            display: flex;
            flex: 0 0 auto;
            align-items: center;
            gap: 8px;
          }
          .barcode-camera-scan {
            display: none;
          }
          .barcode-scan-mobile-label {
            display: none;
          }
        }
        @media (max-width: 640px) {
          .barcode-camera-scan {
            display: block;
          }
          .barcode-scan-desktop-label {
            display: none;
          }
        }
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  )
}