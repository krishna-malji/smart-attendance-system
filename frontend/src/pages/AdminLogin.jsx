"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link, useNavigate } from "react-router-dom";
import axios from 'axios';
import { cn } from "@/lib/utils";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

/* ─── CanvasRevealEffect (Dot Matrix Shader) ──────────────────────────────── */

export const CanvasRevealEffect = ({
  animationSpeed = 10,
  opacities = [0.3, 0.3, 0.3, 0.5, 0.5, 0.5, 0.8, 0.8, 0.8, 1],
  colors = [[0, 255, 255]],
  containerClassName,
  dotSize,
  showGradient = true,
  reverse = false,
}) => {
  return (
    <div className={cn("h-full relative w-full", containerClassName)}>
      <div className="h-full w-full">
        <DotMatrix
          colors={colors ?? [[0, 255, 255]]}
          dotSize={dotSize ?? 3}
          opacities={opacities ?? [0.3, 0.3, 0.3, 0.5, 0.5, 0.5, 0.8, 0.8, 0.8, 1]}
          shader={`
            ${reverse ? 'u_reverse_active' : 'false'}_;
            animation_speed_factor_${animationSpeed.toFixed(1)}_;
          `}
          center={["x", "y"]}
        />
      </div>
      {showGradient && (
        <div className="absolute inset-0 bg-gradient-to-t from-black to-transparent" />
      )}
    </div>
  );
};

const DotMatrix = ({
  colors = [[0, 0, 0]],
  opacities = [0.04, 0.04, 0.04, 0.04, 0.04, 0.08, 0.08, 0.08, 0.08, 0.14],
  totalSize = 20,
  dotSize = 2,
  shader = "",
  center = ["x", "y"],
}) => {
  const uniforms = React.useMemo(() => {
    let colorsArray = [
      colors[0], colors[0], colors[0], colors[0], colors[0], colors[0],
    ];
    if (colors.length === 2) {
      colorsArray = [
        colors[0], colors[0], colors[0], colors[1], colors[1], colors[1],
      ];
    } else if (colors.length === 3) {
      colorsArray = [
        colors[0], colors[0], colors[1], colors[1], colors[2], colors[2],
      ];
    }
    return {
      u_colors: {
        value: colorsArray.map((color) => [
          color[0] / 255, color[1] / 255, color[2] / 255,
        ]),
        type: "uniform3fv",
      },
      u_opacities: { value: opacities, type: "uniform1fv" },
      u_total_size: { value: totalSize, type: "uniform1f" },
      u_dot_size: { value: dotSize, type: "uniform1f" },
      u_reverse: {
        value: shader.includes("u_reverse_active") ? 1 : 0,
        type: "uniform1i",
      },
    };
  }, [colors, opacities, totalSize, dotSize, shader]);

  return (
    <Shader
      source={`
        precision mediump float;
        in vec2 fragCoord;
        uniform float u_time;
        uniform float u_opacities[10];
        uniform vec3 u_colors[6];
        uniform float u_total_size;
        uniform float u_dot_size;
        uniform vec2 u_resolution;
        uniform int u_reverse;
        out vec4 fragColor;
        float PHI = 1.61803398874989484820459;
        float random(vec2 xy) {
            return fract(tan(distance(xy * PHI, xy) * 0.5) * xy.x);
        }
        void main() {
            vec2 st = fragCoord.xy;
            ${center.includes("x") ? "st.x -= abs(floor((mod(u_resolution.x, u_total_size) - u_dot_size) * 0.5));" : ""}
            ${center.includes("y") ? "st.y -= abs(floor((mod(u_resolution.y, u_total_size) - u_dot_size) * 0.5));" : ""}
            float opacity = step(0.0, st.x);
            opacity *= step(0.0, st.y);
            vec2 st2 = vec2(int(st.x / u_total_size), int(st.y / u_total_size));
            float frequency = 5.0;
            float show_offset = random(st2);
            float rand = random(st2 * floor((u_time / frequency) + show_offset + frequency));
            opacity *= u_opacities[int(rand * 10.0)];
            opacity *= 1.0 - step(u_dot_size / u_total_size, fract(st.x / u_total_size));
            opacity *= 1.0 - step(u_dot_size / u_total_size, fract(st.y / u_total_size));
            vec3 color = u_colors[int(show_offset * 6.0)];
            vec2 center_grid = u_resolution / 2.0 / u_total_size;
            float dist_from_center = distance(center_grid, st2);
            float timing_offset_intro = dist_from_center * 0.01 + (random(st2) * 0.15);
            float max_grid_dist = distance(center_grid, vec2(0.0, 0.0));
            float timing_offset_outro = (max_grid_dist - dist_from_center) * 0.02 + (random(st2 + 42.0) * 0.2);
            float current_timing_offset;
            float animation_speed_factor = 0.5;
            if (u_reverse == 1) {
                current_timing_offset = timing_offset_outro;
                opacity *= 1.0 - step(current_timing_offset, u_time * animation_speed_factor);
                opacity *= clamp((step(current_timing_offset + 0.1, u_time * animation_speed_factor)) * 1.25, 1.0, 1.25);
            } else {
                current_timing_offset = timing_offset_intro;
                opacity *= step(current_timing_offset, u_time * animation_speed_factor);
                opacity *= clamp((1.0 - step(current_timing_offset + 0.1, u_time * animation_speed_factor)) * 1.25, 1.0, 1.25);
            }
            fragColor = vec4(color, opacity);
            fragColor.rgb *= fragColor.a;
        }`}
      uniforms={uniforms}
      maxFps={60}
    />
  );
};

const ShaderMaterial = ({ source, uniforms, maxFps = 60 }) => {
  const { size } = useThree();
  const ref = useRef(null);

  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.material.uniforms.u_time.value = clock.getElapsedTime();
  });

  const getUniforms = () => {
    const preparedUniforms = {};
    for (const uniformName in uniforms) {
      const uniform = uniforms[uniformName];
      switch (uniform.type) {
        case "uniform1f":
          preparedUniforms[uniformName] = { value: uniform.value, type: "1f" };
          break;
        case "uniform1i":
          preparedUniforms[uniformName] = { value: uniform.value, type: "1i" };
          break;
        case "uniform3f":
          preparedUniforms[uniformName] = {
            value: new THREE.Vector3().fromArray(uniform.value), type: "3f",
          };
          break;
        case "uniform1fv":
          preparedUniforms[uniformName] = { value: uniform.value, type: "1fv" };
          break;
        case "uniform3fv":
          preparedUniforms[uniformName] = {
            value: uniform.value.map((v) => new THREE.Vector3().fromArray(v)),
            type: "3fv",
          };
          break;
        case "uniform2f":
          preparedUniforms[uniformName] = {
            value: new THREE.Vector2().fromArray(uniform.value), type: "2f",
          };
          break;
        default:
          break;
      }
    }
    preparedUniforms["u_time"] = { value: 0, type: "1f" };
    preparedUniforms["u_resolution"] = {
      value: new THREE.Vector2(size.width * 2, size.height * 2),
    };
    return preparedUniforms;
  };

  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      vertexShader: `
      precision mediump float;
      in vec2 coordinates;
      uniform vec2 u_resolution;
      out vec2 fragCoord;
      void main(){
        float x = position.x;
        float y = position.y;
        gl_Position = vec4(x, y, 0.0, 1.0);
        fragCoord = (position.xy + vec2(1.0)) * 0.5 * u_resolution;
        fragCoord.y = u_resolution.y - fragCoord.y;
      }
      `,
      fragmentShader: source,
      uniforms: getUniforms(),
      glslVersion: THREE.GLSL3,
      blending: THREE.CustomBlending,
      blendSrc: THREE.SrcAlphaFactor,
      blendDst: THREE.OneFactor,
    });
  }, [size.width, size.height, source]);

  return (
    <mesh ref={ref}>
      <planeGeometry args={[2, 2]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
};

const Shader = ({ source, uniforms, maxFps = 60 }) => {
  return (
    <Canvas className="absolute inset-0 h-full w-full">
      <ShaderMaterial source={source} uniforms={uniforms} maxFps={maxFps} />
    </Canvas>
  );
};

/* ─── AdminLogin Component ────────────────────────────────────────────────── */

export const AdminLogin = ({ onLogin, className }) => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [step, setStep] = useState("username"); // "username" | "password" | "createAdmin" | "success"
  const [mode, setMode] = useState("admin"); // "admin" | "user"
  const [initialCanvasVisible, setInitialCanvasVisible] = useState(true);
  const [reverseCanvasVisible, setReverseCanvasVisible] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [newAdminUser, setNewAdminUser] = useState("");
  const [newAdminPass, setNewAdminPass] = useState("");
  const navigate = useNavigate();

  const handleUsernameSubmit = (e) => {
    e.preventDefault();
    if (username) {
      setStep("password");
      setError("");
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (!password) return;
    try {
      let res;
      if (mode === "admin") {
        res = await axios.post('/admin/login', { username, password });
      } else {
        res = await axios.post('/user/login', { employee_id: username, password });
      }
      
      if (res.data.status === 'OK') {
        setReverseCanvasVisible(true);
        setTimeout(() => { setInitialCanvasVisible(false); }, 50);
        setTimeout(() => {
          setStep("success");
          onLogin({ 
            token: res.data.token, 
            username: mode === "admin" ? res.data.username : res.data.name, 
            role: res.data.role,
            employee_id: res.data.employee_id
          });
        }, 2000);
      } else {
        setError(res.data.reason || "Invalid credentials");
      }
    } catch (err) {
      setError(err.response?.data?.detail || err.response?.data?.reason || "Login failed");
    }
  };

  const handleCreateAdmin = async (e) => {
    e.preventDefault();
    if (!newAdminUser || !newAdminPass) return;
    try {
      const res = await axios.post('/admin/create', { username: newAdminUser, password: newAdminPass });
      if (res.data.status === 'OK') {
        setSuccess(res.data.message);
        setNewAdminUser("");
        setNewAdminPass("");
        setTimeout(() => {
          setStep("username");
          setSuccess("");
        }, 2000);
      }
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to create admin");
    }
  };

  const handleBackClick = () => {
    setStep("username");
    setPassword("");
    setError("");
    setSuccess("");
  };

  const toggleMode = (newMode) => {
    setMode(newMode);
    setStep("username");
    setUsername("");
    setPassword("");
    setError("");
    setSuccess("");
    setReverseCanvasVisible(false);
    setInitialCanvasVisible(true);
  };

  return (
    <div className={cn("flex w-full flex-col min-h-screen bg-black relative", className)}>
      {/* Background shader effect */}
      <div className="absolute inset-0 z-0">
        {initialCanvasVisible && (
          <div className="absolute inset-0">
            <CanvasRevealEffect
              animationSpeed={3}
              containerClassName="bg-black"
              colors={[[255, 255, 255], [255, 255, 255]]}
              dotSize={6}
              reverse={false}
            />
          </div>
        )}
        {reverseCanvasVisible && (
          <div className="absolute inset-0">
            <CanvasRevealEffect
              animationSpeed={4}
              containerClassName="bg-black"
              colors={[[255, 255, 255], [255, 255, 255]]}
              dotSize={6}
              reverse={true}
            />
          </div>
        )}
        <div style={{position:'absolute',inset:0,background:'radial-gradient(circle at center, rgba(0,0,0,0.9) 0%, transparent 100%)'}} />
        <div style={{position:'absolute',top:0,left:0,right:0,height:'33%',background:'linear-gradient(to bottom, black, transparent)'}} />
      </div>
      
      {/* Content */}
      <div className="relative z-10 flex flex-col flex-1">
        {/* Top Navigation */}
        <header style={{
          position:'fixed', top:24, left:'50%', transform:'translateX(-50%)', zIndex:20,
          display:'flex', alignItems:'center', gap:24,
          padding:'10px 24px', borderRadius:9999,
          border:'1px solid #333', background:'rgba(31,31,31,0.34)',
          backdropFilter:'blur(8px)', WebkitBackdropFilter:'blur(8px)',
        }}>
          <div style={{display:'flex', alignItems:'center', gap:16, fontSize:14, fontWeight:500}}>
            <button onClick={() => toggleMode("admin")}
              style={{color: mode==="admin" ? '#fff' : '#888', background:'none', border:'none', cursor:'pointer', transition:'color 0.2s'}}>
              Admin Login
            </button>
            <button onClick={() => toggleMode("user")}
              style={{color: mode==="user" ? '#fff' : '#888', background:'none', border:'none', cursor:'pointer', transition:'color 0.2s'}}>
              User Login
            </button>
            <button onClick={() => { setStep("createAdmin"); setError(""); setSuccess(""); }}
              style={{color: step==="createAdmin" ? '#fff' : '#888', background:'none', border:'none', cursor:'pointer', transition:'color 0.2s'}}>
              Create Admin
            </button>
          </div>
          <Link to="/" style={{
            padding:'8px 16px', fontSize:13, border:'1px solid #333',
            background:'rgba(31,31,31,0.62)', color:'#ccc', borderRadius:9999,
            textDecoration:'none', transition:'all 0.2s',
          }}>
            Kiosk
          </Link>
        </header>

        {/* Main Form Area */}
        <div style={{display:'flex', flex:1, flexDirection:'column', justifyContent:'center', alignItems:'center', padding:'0 24px'}}>
          <div style={{width:'100%', maxWidth:400, marginTop:100}}>
            <AnimatePresence mode="wait">

              {/* ─── Username Step ─── */}
              {step === "username" && (
                <motion.div key="username-step"
                  initial={{ opacity: 0, x: -80 }} animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -80 }} transition={{ duration: 0.35, ease: "easeOut" }}
                  style={{textAlign:'center'}}
                >
                  <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 24 }}>
                    <img src="/logo.svg" alt="orevo.io logo" style={{ width: '64px', height: '64px', objectFit: 'contain' }} />
                  </div>
                  <h1 style={{fontSize:'2.5rem', fontWeight:700, lineHeight:1.1, color:'#fff', marginBottom:4}}>
                    {mode === "admin" ? "Welcome Admin" : "Welcome User"}
                  </h1>
                  <p style={{fontSize:'1.5rem', color:'rgba(255,255,255,0.6)', fontWeight:300, marginBottom:24}}>
                    Sign in to orevo.io
                  </p>
                  
                  {error && <div style={{color:'#f87171', fontSize:14, marginBottom:12}}>{error}</div>}
                  
                  <form onSubmit={handleUsernameSubmit}>
                    <div style={{position:'relative'}}>
                      <input type="text"
                        placeholder={mode === "admin" ? "Username" : "Employee ID"}
                        value={username} onChange={(e) => setUsername(e.target.value)}
                        style={{
                          width:'100%', padding:'12px 50px 12px 16px', borderRadius:9999,
                          border:'1px solid rgba(255,255,255,0.12)', background:'transparent',
                          color:'#fff', textAlign:'center', fontSize:15, outline:'none',
                        }}
                        onFocus={(e) => e.target.style.borderColor = 'rgba(255,255,255,0.3)'}
                        onBlur={(e) => e.target.style.borderColor = 'rgba(255,255,255,0.12)'}
                        required
                      />
                      <button type="submit" style={{
                        position:'absolute', right:6, top:6, width:36, height:36, borderRadius:9999,
                        background:'rgba(255,255,255,0.1)', border:'none', color:'#fff', cursor:'pointer',
                        display:'flex', alignItems:'center', justifyContent:'center', fontSize:18,
                      }}>→</button>
                    </div>
                  </form>
                </motion.div>
              )}

              {/* ─── Password Step ─── */}
              {step === "password" && (
                <motion.div key="password-step"
                  initial={{ opacity: 0, x: 80 }} animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 80 }} transition={{ duration: 0.35, ease: "easeOut" }}
                  style={{textAlign:'center'}}
                >
                  <h1 style={{fontSize:'2.5rem', fontWeight:700, lineHeight:1.1, color:'#fff', marginBottom:4}}>
                    Enter Password
                  </h1>
                  <p style={{fontSize:'1.1rem', color:'rgba(255,255,255,0.4)', fontWeight:300, marginBottom:24}}>
                    For <strong style={{color:'rgba(255,255,255,0.7)'}}>{username}</strong>
                  </p>

                  {error && <div style={{color:'#f87171', fontSize:14, marginBottom:12}}>{error}</div>}
                  
                  <form onSubmit={handlePasswordSubmit}>
                    <input type="password" value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password" autoFocus required
                      style={{
                        width:'100%', padding:'12px 16px', borderRadius:9999,
                        border:'1px solid rgba(255,255,255,0.12)', background:'transparent',
                        color:'#fff', textAlign:'center', fontSize:15, outline:'none',
                      }}
                      onFocus={(e) => e.target.style.borderColor = 'rgba(255,255,255,0.3)'}
                      onBlur={(e) => e.target.style.borderColor = 'rgba(255,255,255,0.12)'}
                    />
                    
                    <div style={{display:'flex', gap:12, marginTop:24}}>
                      <motion.button type="button" onClick={handleBackClick}
                        whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                        style={{
                          flex:'0 0 30%', padding:'12px', borderRadius:9999,
                          background:'#fff', color:'#000', fontWeight:500,
                          border:'none', cursor:'pointer', fontSize:15,
                        }}>
                        Back
                      </motion.button>
                      <motion.button type="submit"
                        disabled={!password}
                        style={{
                          flex:1, padding:'12px', borderRadius:9999, fontWeight:500,
                          border: password ? 'none' : '1px solid rgba(255,255,255,0.1)',
                          background: password ? '#fff' : '#111',
                          color: password ? '#000' : 'rgba(255,255,255,0.4)',
                          cursor: password ? 'pointer' : 'not-allowed', fontSize:15,
                        }}>
                        Sign In
                      </motion.button>
                    </div>
                  </form>
                </motion.div>
              )}

              {/* ─── Create Admin Step ─── */}
              {step === "createAdmin" && (
                <motion.div key="create-admin-step"
                  initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 40 }} transition={{ duration: 0.35, ease: "easeOut" }}
                  style={{textAlign:'center'}}
                >
                  <h1 style={{fontSize:'2.2rem', fontWeight:700, lineHeight:1.1, color:'#fff', marginBottom:4}}>
                    Create Admin
                  </h1>
                  <p style={{fontSize:'1rem', color:'rgba(255,255,255,0.4)', fontWeight:300, marginBottom:24}}>
                    Register a new admin account
                  </p>

                  {error && <div style={{color:'#f87171', fontSize:14, marginBottom:12}}>{error}</div>}
                  {success && <div style={{color:'#a3e635', fontSize:14, marginBottom:12}}>{success}</div>}
                  
                  <form onSubmit={handleCreateAdmin} style={{display:'flex', flexDirection:'column', gap:12}}>
                    <input type="text" value={newAdminUser}
                      onChange={(e) => setNewAdminUser(e.target.value)}
                      placeholder="New Admin Username" required
                      style={{
                        width:'100%', padding:'12px 16px', borderRadius:9999,
                        border:'1px solid rgba(255,255,255,0.12)', background:'transparent',
                        color:'#fff', textAlign:'center', fontSize:15, outline:'none',
                      }}
                      onFocus={(e) => e.target.style.borderColor = 'rgba(255,255,255,0.3)'}
                      onBlur={(e) => e.target.style.borderColor = 'rgba(255,255,255,0.12)'}
                    />
                    <input type="password" value={newAdminPass}
                      onChange={(e) => setNewAdminPass(e.target.value)}
                      placeholder="Password" required
                      style={{
                        width:'100%', padding:'12px 16px', borderRadius:9999,
                        border:'1px solid rgba(255,255,255,0.12)', background:'transparent',
                        color:'#fff', textAlign:'center', fontSize:15, outline:'none',
                      }}
                      onFocus={(e) => e.target.style.borderColor = 'rgba(255,255,255,0.3)'}
                      onBlur={(e) => e.target.style.borderColor = 'rgba(255,255,255,0.12)'}
                    />
                    
                    <div style={{display:'flex', gap:12, marginTop:12}}>
                      <motion.button type="button" onClick={handleBackClick}
                        whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                        style={{
                          flex:'0 0 30%', padding:'12px', borderRadius:9999,
                          background:'transparent', color:'#fff', fontWeight:500,
                          border:'1px solid rgba(255,255,255,0.2)', cursor:'pointer', fontSize:15,
                        }}>
                        Back
                      </motion.button>
                      <motion.button type="submit"
                        disabled={!newAdminUser || !newAdminPass}
                        whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                        style={{
                          flex:1, padding:'12px', borderRadius:9999, fontWeight:500,
                          border:'none', cursor: (newAdminUser && newAdminPass) ? 'pointer' : 'not-allowed',
                          background: (newAdminUser && newAdminPass) ? '#fff' : '#222',
                          color: (newAdminUser && newAdminPass) ? '#000' : 'rgba(255,255,255,0.3)',
                          fontSize:15,
                        }}>
                        Create Account
                      </motion.button>
                    </div>
                  </form>
                </motion.div>
              )}

              {/* ─── Success Step ─── */}
              {step === "success" && (
                <motion.div key="success-step"
                  initial={{ opacity: 0, y: 50 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, ease: "easeOut", delay: 0.3 }}
                  style={{textAlign:'center'}}
                >
                  <h1 style={{fontSize:'2.5rem', fontWeight:700, lineHeight:1.1, color:'#fff', marginBottom:4}}>
                    You're in!
                  </h1>
                  <p style={{fontSize:'1.1rem', color:'rgba(255,255,255,0.4)', fontWeight:300}}>Welcome</p>
                  
                  <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.5, delay: 0.5 }}
                    style={{padding:'40px 0'}}
                  >
                    <div style={{
                      margin:'0 auto', width:64, height:64, borderRadius:'50%',
                      background:'linear-gradient(135deg, #fff, rgba(255,255,255,0.7))',
                      display:'flex', alignItems:'center', justifyContent:'center',
                    }}>
                      <svg xmlns="http://www.w3.org/2000/svg" style={{width:32,height:32}} viewBox="0 0 20 20" fill="#000">
                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                      </svg>
                    </div>
                  </motion.div>
                  
                  <motion.button initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                    transition={{ delay: 1 }}
                    onClick={() => navigate("/dashboard")}
                    style={{
                      width:'100%', padding:'12px', borderRadius:9999,
                      background:'#fff', color:'#000', fontWeight:500,
                      border:'none', cursor:'pointer', fontSize:15,
                    }}>
                    Continue to Dashboard
                  </motion.button>
                </motion.div>
              )}

            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminLogin;
