import React from 'react';
import { ShieldCheck, Fingerprint, Activity, Smartphone, Server, Lock } from 'lucide-react';
import { motion } from 'framer-motion';

function SecurityInfo() {
  const securityFeatures = [
    {
      icon: <Fingerprint size={32} className="text-white" />,
      title: "Biometric Face Encoding",
      description: "Orevo.io utilizes buffalo_l and buffalo_sc models to map 512-dimensional facial embeddings. Your raw image is never stored; only the mathematical representation is securely saved.",
      color: "from-gray-800 to-black"
    },
    {
      icon: <Activity size={32} className="text-white" />,
      title: "Active Liveness Detection",
      description: "To prevent spoofing attacks (like photos or screens), our system uses MediaPipe to require live micro-expressions, analyzing eye blinks and head motion in real-time.",
      color: "from-gray-800 to-black"
    },
    {
      icon: <Smartphone size={32} className="text-white" />,
      title: "Proximity Validation",
      description: "Dual-factor authentication is enforced via Bluetooth MAC address validation. The system confirms your mobile device is physically present within 5 meters of the kiosk.",
      color: "from-gray-800 to-black"
    },
    {
      icon: <Server size={32} className="text-white" />,
      title: "Voice DTW Verification",
      description: "High-security zones utilize Dynamic Time Warping (DTW) to analyze MFCC features of your voice passphrase, preventing replay and deepfake voice attacks.",
      color: "from-gray-800 to-black"
    }
  ];

  return (
    <div className="page" style={{ color: '#fff', backgroundColor: '#000', minHeight: '100vh', padding: '40px' }}>
      <div className="page-content" style={{ maxWidth: '1000px', margin: '0 auto' }}>
        
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          style={{ textAlign: 'center', marginBottom: '60px' }}
        >
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '20px' }}>
            <div style={{ padding: '20px', borderRadius: '50%', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }}>
              <ShieldCheck size={48} color="#fff" />
            </div>
          </div>
          <h1 style={{ fontSize: '3rem', fontWeight: 700, letterSpacing: '-1px', marginBottom: '16px' }}>Enterprise-Grade Security</h1>
          <p style={{ fontSize: '1.2rem', color: '#888', maxWidth: '600px', margin: '0 auto' }}>
            Orevo.io implements a zero-trust multi-factor biometric pipeline to guarantee 100% attendance authenticity.
          </p>
        </motion.div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '24px' }}>
          {securityFeatures.map((feature, idx) => (
            <motion.div 
              key={idx}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: idx * 0.1 }}
              style={{
                background: 'linear-gradient(145deg, rgba(30,30,30,0.6) 0%, rgba(10,10,10,0.8) 100%)',
                border: '1px solid rgba(255,255,255,0.05)',
                borderRadius: '16px',
                padding: '32px',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px'
              }}
            >
              <div style={{ 
                width: '64px', height: '64px', borderRadius: '12px', 
                background: 'rgba(255,255,255,0.05)', 
                display: 'flex', alignItems: 'center', justifyContent: 'center' 
              }}>
                {feature.icon}
              </div>
              <h3 style={{ fontSize: '1.4rem', fontWeight: 600 }}>{feature.title}</h3>
              <p style={{ color: '#888', lineHeight: 1.6, fontSize: '0.95rem' }}>{feature.description}</p>
            </motion.div>
          ))}
        </div>

        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.6 }}
          style={{ 
            marginTop: '60px', padding: '32px', borderRadius: '16px', 
            background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)',
            display: 'flex', alignItems: 'center', gap: '24px'
          }}
        >
          <Lock size={40} color="#666" />
          <div>
            <h4 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '8px' }}>Data Privacy & Compliance</h4>
            <p style={{ color: '#666', fontSize: '0.9rem', lineHeight: 1.5 }}>
              All biometric data is processed entirely on-premise within the secure kiosk environment. No identifiable facial images are transmitted over the internet, ensuring full compliance with GDPR and local privacy regulations.
            </p>
          </div>
        </motion.div>

      </div>
    </div>
  );
}

export default SecurityInfo;
