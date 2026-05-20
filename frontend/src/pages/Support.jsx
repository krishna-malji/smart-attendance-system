import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageCircle, Mail, Phone, Cpu, CheckCircle2, AlertCircle, ChevronDown } from 'lucide-react';

function Support() {
  const [activeFaq, setActiveFaq] = useState(null);

  const faqs = [
    {
      q: "My face isn't being recognized during check-in.",
      a: "Ensure you are standing within 2 feet of the kiosk camera in a well-lit area. Remove any heavy glare glasses or masks. If the issue persists, contact your Admin to re-enroll your facial profile."
    },
    {
      q: "Why is my Liveness check failing?",
      a: "The liveness detection requires a clear, deliberate action. Please ensure you look directly at the camera and perform a visible blink or slight head turn when prompted."
    },
    {
      q: "How do I update my Bluetooth MAC address?",
      a: "Bluetooth MAC addresses must be registered by a System Administrator. Please visit the IT desk with your mobile device to have your employee profile updated."
    },
    {
      q: "The kiosk says 'Voice Mismatch'. What do I do?",
      a: "Voice biometrics are sensitive to background noise. Step closer to the microphone, speak your passphrase clearly at a normal volume, and ensure the surrounding area is quiet."
    }
  ];

  return (
    <div className="page" style={{ color: '#fff', backgroundColor: '#000', minHeight: '100vh', padding: '40px' }}>
      <div className="page-content" style={{ maxWidth: '1000px', margin: '0 auto' }}>
        
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '40px', alignItems: 'start' }}>
          
          {/* Left Column: Contact & System Status */}
          <div>
            <motion.h1 
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              style={{ fontSize: '3rem', fontWeight: 700, letterSpacing: '-1px', marginBottom: '20px' }}
            >
              Orevo.io Support
            </motion.h1>
            <motion.p 
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.1 }}
              style={{ fontSize: '1.1rem', color: '#888', marginBottom: '40px' }}
            >
              Need assistance? Our technical support team is available 24/7. 
            </motion.p>

            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '48px' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '20px', background: 'rgba(255,255,255,0.03)', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.05)' }}>
                <Mail color="#888" />
                <div>
                  <div style={{ fontSize: '0.85rem', color: '#666', textTransform: 'uppercase', letterSpacing: '1px' }}>Email Support</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 500 }}>support@orevo.io</div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '20px', background: 'rgba(255,255,255,0.03)', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.05)' }}>
                <Phone color="#888" />
                <div>
                  <div style={{ fontSize: '0.85rem', color: '#666', textTransform: 'uppercase', letterSpacing: '1px' }}>Priority Hotline</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 500 }}>+1 (800) 555-OREVO</div>
                </div>
              </div>
            </motion.div>

            {/* System Status Mock */}
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              style={{ padding: '24px', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.05)', background: 'linear-gradient(180deg, rgba(20,20,20,1) 0%, rgba(0,0,0,1) 100%)' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
                <Cpu size={20} color="#fff" />
                <h3 style={{ fontSize: '1.2rem', fontWeight: 600 }}>System Status</h3>
              </div>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#888', fontSize: '0.95rem' }}>Biometric Engine</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#4ade80', fontSize: '0.85rem' }}>
                    <CheckCircle2 size={14} /> Operational
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#888', fontSize: '0.95rem' }}>Database Sync</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#4ade80', fontSize: '0.85rem' }}>
                    <CheckCircle2 size={14} /> Operational
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#888', fontSize: '0.95rem' }}>External API (Weather)</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#fbbf24', fontSize: '0.85rem' }}>
                    <AlertCircle size={14} /> Degraded
                  </div>
                </div>
              </div>
            </motion.div>
          </div>

          {/* Right Column: FAQ */}
          <motion.div 
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
              <MessageCircle size={24} color="#fff" />
              <h2 style={{ fontSize: '1.8rem', fontWeight: 600 }}>Common Issues</h2>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {faqs.map((faq, i) => (
                <div 
                  key={i} 
                  style={{ 
                    border: '1px solid rgba(255,255,255,0.05)', 
                    borderRadius: '12px', 
                    background: activeFaq === i ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.02)',
                    overflow: 'hidden',
                    transition: 'background 0.3s'
                  }}
                >
                  <button 
                    onClick={() => setActiveFaq(activeFaq === i ? null : i)}
                    style={{ 
                      width: '100%', padding: '20px', background: 'none', border: 'none', 
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      color: '#fff', fontSize: '1.05rem', fontWeight: 500, cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    {faq.q}
                    <motion.div animate={{ rotate: activeFaq === i ? 180 : 0 }}>
                      <ChevronDown size={20} color="#888" />
                    </motion.div>
                  </button>
                  <AnimatePresence>
                    {activeFaq === i && (
                      <motion.div 
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        style={{ overflow: 'hidden' }}
                      >
                        <p style={{ padding: '0 20px 20px', color: '#888', lineHeight: 1.6 }}>
                          {faq.a}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ))}
            </div>
          </motion.div>

        </div>
      </div>
    </div>
  );
}

export default Support;
