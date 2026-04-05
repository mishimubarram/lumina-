import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Camera, Upload, Sparkles, User, LogOut, RefreshCw, 
  Shirt, Gem, Trash2, Heart, ShoppingBag, 
  Sparkle, LayoutGrid, ShieldCheck, Zap, 
  Stethoscope, Info, ExternalLink, Star
} from 'lucide-react';
import { GoogleGenAI, Type } from "@google/genai";
import { auth, db, googleProvider, OperationType, handleFirestoreError, isConfigValid } from './firebase';
import { signInWithPopup, signOut, onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { collection, addDoc, query, where, onSnapshot, orderBy, deleteDoc, doc, Timestamp, setDoc } from 'firebase/firestore';

// Initialize Gemini
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

type Section = 'stylist' | 'skin' | 'shop' | 'library' | 'profile' | 'partner';

interface Outfit {
  id?: string;
  userId: string;
  type: 'Casual' | 'Business' | 'Night Out';
  description: string;
  imageUrl: string;
  jewelrySuggestions: string;
  createdAt: any;
}

interface SkinAnalysis {
  id?: string;
  userId: string;
  type: string;
  concerns: string[];
  solutions: string[];
  recommendedProducts: Product[];
  imageUrl?: string;
  createdAt?: any;
}

interface Product {
  id: string;
  name: string;
  brand: string;
  price: string;
  imageUrl: string;
  link: string;
  isPromoted: boolean;
  category: 'fashion' | 'skincare' | 'jewelry';
  description?: string;
  companyDescription?: string;
}

interface PartnerProduct {
  id?: string;
  companyName: string;
  companyDescription: string;
  productName: string;
  productDescription: string;
  price: number;
  promotionFee: number;
  imageUrl: string;
  category: 'Fashion' | 'Beauty' | 'Jewelry';
  createdAt: any;
  partnerId: string;
}

export default function App() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [activeSection, setActiveSection] = useState<Section>('stylist');
  const [isPro, setIsPro] = useState(() => {
    const saved = localStorage.getItem('lumina_pro');
    return saved === 'true';
  });

  useEffect(() => {
    localStorage.setItem('lumina_pro', isPro.toString());
  }, [isPro]);
  
  // Stylist State
  const [itemImage, setItemImage] = useState<string | null>(null);
  const [faceImage, setFaceImage] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const [savedOutfits, setSavedOutfits] = useState<Outfit[]>([]);

  // Skin State
  const [skinImage, setSkinImage] = useState<string | null>(null);
  const [skinAnalysis, setSkinAnalysis] = useState<SkinAnalysis | null>(null);
  const [isSkinAnalyzing, setIsSkinAnalyzing] = useState(false);
  const [savedSkinAnalyses, setSavedSkinAnalyses] = useState<SkinAnalysis[]>([]);

  // Shop State
  const [promotedProducts, setPromotedProducts] = useState<Product[]>([
    { id: '1', name: 'Silk Midi Skirt', brand: 'Lumina Luxe', price: '$120', imageUrl: 'https://picsum.photos/seed/skirt/400/400', link: '#', isPromoted: true, category: 'fashion' },
    { id: '2', name: 'Hyaluronic Serum', brand: 'Glow Lab', price: '$45', imageUrl: 'https://picsum.photos/seed/serum/400/400', link: '#', isPromoted: true, category: 'skincare' },
    { id: '3', name: 'Gold Hoop Earrings', brand: 'Aura Jewelry', price: '$85', imageUrl: 'https://picsum.photos/seed/hoops/400/400', link: '#', isPromoted: true, category: 'jewelry' },
  ]);

  const [showCamera, setShowCamera] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [credits, setCredits] = useState(() => {
    const saved = localStorage.getItem('lumina_credits');
    return saved ? parseInt(saved) : 5;
  });

  useEffect(() => {
    localStorage.setItem('lumina_credits', credits.toString());
  }, [credits]);

  const [partnerProducts, setPartnerProducts] = useState<PartnerProduct[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | PartnerProduct | null>(null);
  const [isAddingProduct, setIsAddingProduct] = useState(false);
  const [newProduct, setNewProduct] = useState({
    companyName: '',
    companyDescription: '',
    productName: '',
    productDescription: '',
    price: 0,
    promotionFee: 0,
    imageUrl: '',
    category: 'Fashion' as const
  });

  useEffect(() => {
    if (!isConfigValid) {
      setIsAuthReady(true);
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (user && isConfigValid) {
      const qOutfits = query(
        collection(db, 'outfits'),
        where('userId', '==', user.uid),
        orderBy('createdAt', 'desc')
      );
      const unsubOutfits = onSnapshot(qOutfits, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Outfit));
        setSavedOutfits(data);
      }, (error) => {
        console.error("Firestore error (outfits):", error);
      });

      const qSkin = query(
        collection(db, 'skinAnalyses'),
        where('userId', '==', user.uid),
        orderBy('createdAt', 'desc')
      );
      const unsubSkin = onSnapshot(qSkin, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as SkinAnalysis));
        setSavedSkinAnalyses(data);
      }, (error) => {
        console.error("Firestore error (skin):", error);
      });

      return () => {
        unsubOutfits();
        unsubSkin();
      };
    }
  }, [user]);

  useEffect(() => {
    if (user && isConfigValid) {
      const unsubUser = onSnapshot(doc(db, 'users', user.uid), (doc) => {
        if (doc.exists()) {
          const data = doc.data();
          setIsPro(data.isPro || false);
          if (data.credits !== undefined) setCredits(data.credits);
        }
      });

      const qPartner = query(collection(db, 'partnerProducts'), orderBy('createdAt', 'desc'));
      const unsubPartner = onSnapshot(qPartner, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as PartnerProduct));
        setPartnerProducts(data);
      });

      return () => {
        unsubUser();
        unsubPartner();
      };
    } else if (user && !isConfigValid) {
      // Simulated user: load credits from localStorage
      const savedCredits = localStorage.getItem('lumina_credits');
      if (savedCredits) setCredits(parseInt(savedCredits));
      
      // Still load partner products
      const qPartner = query(collection(db, 'partnerProducts'), orderBy('createdAt', 'desc'));
      const unsubPartner = onSnapshot(qPartner, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as PartnerProduct));
        setPartnerProducts(data);
      });
      return () => unsubPartner();
    } else if (!user) {
      // Load public partner products for guests
      const qPartner = query(collection(db, 'partnerProducts'), orderBy('createdAt', 'desc'));
      const unsubPartner = onSnapshot(qPartner, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as PartnerProduct));
        setPartnerProducts(data);
      });
      return () => unsubPartner();
    }
  }, [user]);

  const useCredit = async () => {
    if (isPro) return true;
    if (credits <= 0) {
      alert("You've run out of credits! Please upgrade to Pro or buy more credits ($2/credit).");
      return false;
    }
    const newCredits = credits - 1;
    setCredits(newCredits);
    if (user && isConfigValid) {
      await setDoc(doc(db, 'users', user.uid), { credits: newCredits }, { merge: true });
    }
    return true;
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user && isConfigValid) {
      alert("Please sign in to add products for promotion.");
      return;
    }
    try {
      const productData = {
        ...newProduct,
        partnerId: user?.uid || 'guest',
        createdAt: Timestamp.now()
      };
      if (isConfigValid) {
        await addDoc(collection(db, 'partnerProducts'), productData);
      } else {
        setPartnerProducts([productData as PartnerProduct, ...partnerProducts]);
      }
      setIsAddingProduct(false);
      setNewProduct({
        companyName: '',
        companyDescription: '',
        productName: '',
        productDescription: '',
        price: 0,
        promotionFee: 0,
        imageUrl: '',
        category: 'Fashion'
      });
      alert("Product added successfully! Our team will review it for promotion.");
    } catch (err) {
      console.error("Error adding product:", err);
    }
  };

  const handleUpgrade = async () => {
    if (!user || !isConfigValid) {
      setIsPro(true); // Local state for guest
      return;
    }
    try {
      await setDoc(doc(db, 'users', user.uid), { isPro: true }, { merge: true });
      setIsPro(true);
    } catch (err) {
      console.error("Upgrade error:", err);
    }
  };
  const handleLogin = async () => {
    if (!isConfigValid) {
      // Simulate login for Demo Mode
      setUser({
        uid: 'demo-user-123',
        displayName: 'Demo User',
        email: 'demo@lumina.ai',
        photoURL: 'https://picsum.photos/seed/user/200/200'
      } as any);
      setIsAuthReady(true);
      return;
    }
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error("Login error:", error);
    }
  };

  const handleLogout = async () => {
    if (!isConfigValid) {
      setUser(null);
      setOutfits([]);
      setSkinAnalysis(null);
      return;
    }
    try {
      await signOut(auth);
      setOutfits([]);
      setSkinAnalysis(null);
    } catch (error) {
      console.error("Logout error:", error);
    }
  };

  const startCamera = async () => {
    setShowCamera(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.error("Camera error:", err);
      setShowCamera(false);
    }
  };

  const captureImage = (type: 'face' | 'skin') => {
    if (videoRef.current && canvasRef.current) {
      const context = canvasRef.current.getContext('2d');
      if (context) {
        canvasRef.current.width = videoRef.current.videoWidth;
        canvasRef.current.height = videoRef.current.videoHeight;
        context.drawImage(videoRef.current, 0, 0);
        const dataUrl = canvasRef.current.toDataURL('image/jpeg');
        if (type === 'face') setFaceImage(dataUrl);
        else setSkinImage(dataUrl);
        
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach(track => track.stop());
        setShowCamera(false);
      }
    }
  };

  const generateOutfits = async () => {
    if (!itemImage || !faceImage) return;
    const canProceed = await useCredit();
    if (!canProceed) return;
    
    setIsAnalyzing(true);
    setOutfits([]);

    try {
      const itemBase64 = itemImage.split(',')[1];
      const faceBase64 = faceImage.split(',')[1];

      console.log("Generating outfits...");
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: {
          parts: [
            { inlineData: { data: itemBase64, mimeType: "image/jpeg" } },
            { inlineData: { data: faceBase64, mimeType: "image/jpeg" } },
            { text: "Analyze the clothing item and the face. Generate 3 distinct outfits (Casual, Business, Night Out). For each, provide a detailed description, jewelry suggestions based on face features, and a flat-lay image prompt. Return ONLY JSON." }
          ]
        },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              outfits: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    type: { type: Type.STRING },
                    description: { type: Type.STRING },
                    jewelrySuggestions: { type: Type.STRING },
                    imagePrompt: { type: Type.STRING }
                  },
                  required: ["type", "description", "jewelrySuggestions", "imagePrompt"]
                }
              }
            }
          }
        }
      });

      console.log("AI Response received:", response.text);
      const analysis = JSON.parse(response.text || '{"outfits":[]}');
      const generated: Outfit[] = [];

      for (const o of analysis.outfits) {
        try {
          const imgRes = await ai.models.generateContent({
            model: 'gemini-2.5-flash-image',
            contents: { parts: [{ text: `Professional high-end fashion flat-lay photograph on white background: ${o.imagePrompt}` }] },
            config: { imageConfig: { aspectRatio: "1:1" } }
          });

          let url = '';
          for (const p of imgRes.candidates?.[0]?.content?.parts || []) {
            if (p.inlineData) { url = `data:image/png;base64,${p.inlineData.data}`; break; }
          }

          const outfit: Outfit = {
            userId: user?.uid || 'guest',
            type: o.type as any,
            description: o.description,
            jewelrySuggestions: o.jewelrySuggestions,
            imageUrl: url || 'https://picsum.photos/seed/outfit/400/400',
            createdAt: Timestamp.now()
          };
          generated.push(outfit);
          if (isConfigValid && user) await addDoc(collection(db, 'outfits'), outfit);
        } catch (imgErr) {
          console.error("Image generation error:", imgErr);
        }
      }
      setOutfits(generated);
    } catch (err) { 
      console.error("AI Error:", err); 
      alert("AI analysis failed. Please try again with clearer photos.");
    } finally { 
      setIsAnalyzing(false); 
    }
  };

  const analyzeSkin = async () => {
    if (!skinImage) return;
    const canProceed = await useCredit();
    if (!canProceed) return;

    setIsSkinAnalyzing(true);
    try {
      const base64 = skinImage.split(',')[1];
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: {
          parts: [
            { inlineData: { data: base64, mimeType: "image/jpeg" } },
            { text: "Analyze this skin for type (oily/dry/etc), concerns (acne, redness, etc), and suggest solutions. Also suggest 3 types of products that would help. Return ONLY JSON." }
          ]
        },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              type: { type: Type.STRING },
              concerns: { type: Type.ARRAY, items: { type: Type.STRING } },
              solutions: { type: Type.ARRAY, items: { type: Type.STRING } },
              productTypes: { type: Type.ARRAY, items: { type: Type.STRING } }
            }
          }
        }
      });
      const data = JSON.parse(response.text || '{}');
      
      // Simulate finding promoted products based on analysis
      const recommended: Product[] = [
        { id: 'p1', name: 'Advanced Repair Cream', brand: 'Dermacare Pro', price: '$38', imageUrl: 'https://picsum.photos/seed/cream/400/400', link: '#', isPromoted: true, category: 'skincare', description: 'A medical-grade repair cream for sensitive skin.', companyDescription: 'Dermacare Pro is a leading clinical skincare brand.' },
        { id: 'p2', name: 'Gentle Cleanser', brand: 'Pure Skin', price: '$22', imageUrl: 'https://picsum.photos/seed/wash/400/400', link: '#', isPromoted: true, category: 'skincare', description: 'Sulfate-free cleanser for daily use.', companyDescription: 'Pure Skin focuses on organic, gentle ingredients.' },
      ];

      const analysisResult: SkinAnalysis = {
        userId: user?.uid || 'guest',
        type: data.type,
        concerns: data.concerns,
        solutions: data.solutions,
        recommendedProducts: recommended,
        imageUrl: skinImage,
        createdAt: Timestamp.now()
      };

      setSkinAnalysis(analysisResult);

      // Save to Firestore only if configured
      if (isConfigValid && user) {
        try {
          await addDoc(collection(db, 'skinAnalyses'), {
            userId: analysisResult.userId,
            type: analysisResult.type,
            concerns: analysisResult.concerns,
            solutions: analysisResult.solutions,
            imageUrl: analysisResult.imageUrl,
            createdAt: analysisResult.createdAt
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, 'skinAnalyses');
        }
      }
    } catch (err) { 
      console.error("Skin AI Error:", err); 
      alert("Skin analysis failed. Please try again.");
    } finally { 
      setIsSkinAnalyzing(false); 
    }
  };

  if (!isAuthReady) return <div className="min-h-screen bg-stone-50 flex items-center justify-center"><RefreshCw className="w-8 h-8 text-stone-400 animate-spin" /></div>;

  return (
    <div className="min-h-screen bg-stone-50 text-brand-dark font-sans selection:bg-brand-rose selection:text-brand-dark">
      {/* Top Banner */}
      {!isConfigValid && (
        <div className="bg-amber-50 border-b border-amber-200 px-6 py-2 text-center">
          <p className="text-[10px] uppercase tracking-widest text-amber-700 font-bold">
            Guest Mode Active • Cloud Sync Disabled
          </p>
        </div>
      )}

      {/* Navigation */}
      <nav className="fixed bottom-6 left-1/2 -translate-x-1/2 glass rounded-full px-6 py-3 flex items-center gap-6 z-50 shadow-2xl shadow-brand-dark/20">
        <NavButton active={activeSection === 'stylist'} onClick={() => setActiveSection('stylist')} icon={<Shirt size={20} strokeWidth={activeSection === 'stylist' ? 2.5 : 2} />} label="Style" />
        <NavButton active={activeSection === 'skin'} onClick={() => setActiveSection('skin')} icon={<Stethoscope size={20} strokeWidth={activeSection === 'skin' ? 2.5 : 2} />} label="Skin" />
        <NavButton active={activeSection === 'shop'} onClick={() => setActiveSection('shop')} icon={<ShoppingBag size={20} strokeWidth={activeSection === 'shop' ? 2.5 : 2} />} label="Shop" />
        <NavButton active={activeSection === 'partner'} onClick={() => setActiveSection('partner')} icon={<Star size={20} strokeWidth={activeSection === 'partner' ? 2.5 : 2} />} label="Partner" />
        <NavButton active={activeSection === 'library'} onClick={() => setActiveSection('library')} icon={<LayoutGrid size={20} strokeWidth={activeSection === 'library' ? 2.5 : 2} />} label="History" />
        <NavButton active={activeSection === 'profile'} onClick={() => setActiveSection('profile')} icon={<User size={20} strokeWidth={activeSection === 'profile' ? 2.5 : 2} />} label="Me" />
      </nav>

      {/* Header */}
      <header className="px-8 py-6 flex items-center justify-between sticky top-0 bg-stone-50/80 backdrop-blur-md z-40 border-b border-stone-100">
        <div className="flex items-center gap-3">
          <motion.div 
            whileHover={{ rotate: 180 }}
            className="w-10 h-10 bg-brand-dark rounded-xl flex items-center justify-center shadow-lg shadow-brand-dark/20"
          >
            <Sparkle className="text-white w-6 h-6" />
          </motion.div>
          <h1 className="text-2xl font-serif font-bold tracking-tight">Lumina</h1>
        </div>
        <div className="flex items-center gap-4">
          <div className="hidden md:flex items-center gap-2 px-4 py-2 bg-white rounded-full border border-stone-100 shadow-sm">
            <Zap className="w-4 h-4 text-brand-gold fill-brand-gold" />
            <span className="text-xs font-bold">{isPro ? 'Unlimited' : `${credits} Credits`}</span>
          </div>
          {isPro ? (
            <span className="px-3 py-1 bg-brand-gold/10 text-brand-gold text-[10px] font-bold rounded-full border border-brand-gold/20 flex items-center gap-1">
              <Star className="w-3 h-3 fill-brand-gold" /> PRO
            </span>
          ) : (
            <button onClick={handleUpgrade} className="text-[10px] font-bold text-slate-400 hover:text-brand-gold transition-colors underline underline-offset-4">UPGRADE</button>
          )}
          {user && <button onClick={handleLogout} className="p-2 hover:bg-stone-100 rounded-full transition-colors"><LogOut className="w-5 h-5" /></button>}
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-8 pb-32">
        <AnimatePresence mode="wait">
          {activeSection === 'stylist' && (
            <motion.div key="stylist" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="space-y-12">
              <div className="max-w-2xl">
                <h2 className="text-5xl font-serif font-bold mb-4 leading-tight">Your Personal <br/><span className="italic text-brand-gold">Style Architect</span></h2>
                <p className="text-stone-500 text-lg">Upload a piece of clothing and your face to unlock personalized outfit blueprints.</p>
              </div>

              <div className="grid lg:grid-cols-2 gap-12">
                <div className="space-y-8">
                  <div className="grid grid-cols-2 gap-6">
                    <UploadCard label="The Piece" image={itemImage} onUpload={(img) => setItemImage(img)} onClear={() => setItemImage(null)} />
                    <UploadCard label="Your Face" image={faceImage} onUpload={(img) => setFaceImage(img)} onClear={() => setFaceImage(null)} isCamera onCameraClick={startCamera} />
                  </div>
                  <button disabled={!itemImage || !faceImage || isAnalyzing} onClick={generateOutfits} className="btn-primary w-full flex items-center justify-center gap-3 py-5 text-lg shadow-2xl shadow-stone-200">
                    {isAnalyzing ? <RefreshCw className="animate-spin" /> : <Zap className="w-5 h-5" />}
                    {isAnalyzing ? 'Architecting Looks...' : 'Generate Style Blueprints'}
                  </button>
                </div>

                <div className="space-y-8">
                  <h3 className="text-xl font-serif font-bold flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-brand-gold" /> Curated Recommendations
                  </h3>
                  {outfits.length > 0 ? (
                    <div className="space-y-6">
                      {outfits.map((o, i) => <OutfitCard key={i} outfit={o} index={i} />)}
                    </div>
                  ) : (
                    <div className="h-[400px] card flex flex-col items-center justify-center text-center border-dashed border-2">
                      <div className="w-16 h-16 bg-stone-50 rounded-full flex items-center justify-center mb-4"><Shirt className="text-stone-200" /></div>
                      <p className="text-stone-400 max-w-xs">Upload your inputs to see your personalized style analysis.</p>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {activeSection === 'skin' && (
            <motion.div key="skin" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="space-y-12">
              <div className="max-w-2xl">
                <h2 className="text-5xl font-serif font-bold mb-4 leading-tight">AI <span className="italic text-brand-gold">Dermatology</span> <br/>& Skin Health</h2>
                <p className="text-stone-500 text-lg">Analyze skin concerns and receive professional-grade solution blueprints.</p>
              </div>

              <div className="grid lg:grid-cols-2 gap-12">
                <div className="space-y-8">
                  <UploadCard label="Skin Area" image={skinImage} onUpload={(img) => setSkinImage(img)} onClear={() => setSkinImage(null)} isCamera onCameraClick={startCamera} fullWidth />
                  <button disabled={!skinImage || isSkinAnalyzing} onClick={analyzeSkin} className="btn-primary w-full flex items-center justify-center gap-3 py-5 text-lg">
                    {isSkinAnalyzing ? <RefreshCw className="animate-spin" /> : <Stethoscope className="w-5 h-5" />}
                    {isSkinAnalyzing ? 'Analyzing Skin...' : 'Start Skin Analysis'}
                  </button>
                </div>

                <div className="space-y-8">
                  {skinAnalysis ? (
                    <div className="space-y-6">
                      <div className="card bg-brand-rose/30 border-brand-rose">
                        <h4 className="text-sm font-bold uppercase tracking-widest text-stone-400 mb-4">Analysis Results</h4>
                        <div className="space-y-4">
                          <div>
                            <p className="text-xs font-bold text-stone-400">SKIN TYPE</p>
                            <p className="text-xl font-serif font-bold">{skinAnalysis.type}</p>
                          </div>
                          <div>
                            <p className="text-xs font-bold text-stone-400">CONCERNS DETECTED</p>
                            <div className="flex flex-wrap gap-2 mt-2">
                              {skinAnalysis.concerns.map((c, i) => <span key={i} className="px-3 py-1 bg-white rounded-full text-xs font-medium border border-stone-100">{c}</span>)}
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="card">
                        <h4 className="text-sm font-bold uppercase tracking-widest text-stone-400 mb-4">Recommended Regimen</h4>
                        <ul className="space-y-3">
                          {skinAnalysis.solutions.map((s, i) => (
                            <li key={i} className="flex gap-3 text-sm text-stone-600">
                              <ShieldCheck className="w-5 h-5 text-green-500 shrink-0" /> {s}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="space-y-4">
                        <h4 className="text-sm font-bold uppercase tracking-widest text-stone-400">Partner Solutions</h4>
                        <div className="grid grid-cols-2 gap-4">
                          {skinAnalysis.recommendedProducts.map(p => <ProductCard key={p.id} product={p} />)}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="h-[400px] card flex flex-col items-center justify-center text-center border-dashed border-2">
                      <div className="w-16 h-16 bg-stone-50 rounded-full flex items-center justify-center mb-4"><Stethoscope className="text-stone-200" /></div>
                      <p className="text-stone-400 max-w-xs">Upload a clear photo of your skin for analysis.</p>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {activeSection === 'shop' && (
            <motion.div key="shop" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="space-y-12">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div className="max-w-2xl">
                  <h2 className="text-5xl font-serif font-bold mb-4 leading-tight">The <span className="italic text-brand-gold">Curated</span> Shop</h2>
                  <p className="text-stone-500 text-lg">Exclusive partner products selected for your unique profile.</p>
                </div>
                <div className="flex gap-2 bg-white p-1 rounded-full border border-stone-100 shadow-sm">
                  <button className="px-6 py-2 bg-brand-dark text-white rounded-full text-xs font-bold">ALL</button>
                  <button className="px-6 py-2 hover:bg-stone-50 rounded-full text-xs font-bold text-stone-400 transition-colors">FASHION</button>
                  <button className="px-6 py-2 hover:bg-stone-50 rounded-full text-xs font-bold text-stone-400 transition-colors">BEAUTY</button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
                {promotedProducts.map(p => <ProductCard key={p.id} product={p} large onClick={() => setSelectedProduct(p)} />)}
                {partnerProducts.map(p => (
                  <ProductCard 
                    key={p.id} 
                    product={{
                      id: p.id || '',
                      name: p.productName,
                      brand: p.companyName,
                      price: `$${p.price}`,
                      imageUrl: p.imageUrl,
                      link: '#',
                      isPromoted: true,
                      category: p.category.toLowerCase() as any,
                      description: p.productDescription,
                      companyDescription: p.companyDescription
                    }} 
                    large 
                    onClick={() => setSelectedProduct({
                      id: p.id || '',
                      name: p.productName,
                      brand: p.companyName,
                      price: `$${p.price}`,
                      imageUrl: p.imageUrl,
                      link: '#',
                      isPromoted: true,
                      category: p.category.toLowerCase() as any,
                      description: p.productDescription,
                      companyDescription: p.companyDescription
                    })}
                  />
                ))}
                <motion.div 
                  whileHover={{ y: -5 }}
                  onClick={() => setActiveSection('partner')}
                  className="card bg-brand-dark flex flex-col items-center justify-center text-center p-12 group cursor-pointer relative overflow-hidden"
                >
                  <div className="relative z-10">
                    <div className="w-16 h-16 bg-white/10 rounded-full flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                      <Star className="text-brand-gold fill-brand-gold" />
                    </div>
                    <h4 className="text-white font-serif text-xl mb-2">Partner with Lumina</h4>
                    <p className="text-stone-400 text-sm mb-6">Promote your products to our AI-driven community.</p>
                    <button className="text-brand-gold text-xs font-bold tracking-widest uppercase border-b border-brand-gold">Get Started</button>
                  </div>
                  <div className="absolute inset-0 bg-gradient-to-br from-brand-gold/5 to-transparent" />
                </motion.div>
              </div>
            </motion.div>
          )}

          {activeSection === 'partner' && (
            <motion.div key="partner" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="max-w-4xl mx-auto space-y-12">
              <div className="text-center space-y-4">
                <h2 className="text-5xl font-serif font-bold">Partner <span className="italic text-brand-gold">Portal</span></h2>
                <p className="text-stone-500 text-lg max-w-xl mx-auto">Showcase your brand to thousands of style-conscious users through AI-driven recommendations.</p>
              </div>

              {!isAddingProduct ? (
                <div className="grid md:grid-cols-2 gap-8">
                  <div className="card p-10 space-y-6 bg-white border-stone-100 shadow-xl shadow-stone-200/50">
                    <div className="w-14 h-14 bg-brand-rose rounded-2xl flex items-center justify-center">
                      <Zap className="text-brand-dark w-6 h-6" />
                    </div>
                    <h3 className="text-2xl font-serif font-bold">Promote Your Product</h3>
                    <p className="text-stone-500 text-sm">Add your product to our curated shop and AI recommendation engine. We charge a small promotion fee per successful match.</p>
                    <button onClick={() => setIsAddingProduct(true)} className="btn-primary w-full py-4">Add New Product</button>
                  </div>
                  <div className="card p-10 space-y-6 bg-brand-dark text-white border-none shadow-xl shadow-brand-dark/20">
                    <div className="w-14 h-14 bg-brand-gold rounded-2xl flex items-center justify-center">
                      <Star className="text-brand-dark w-6 h-6" />
                    </div>
                    <h3 className="text-2xl font-serif font-bold">Partner Analytics</h3>
                    <p className="text-stone-400 text-sm">Track your product's performance, click-through rates, and AI matching accuracy in real-time.</p>
                    <button className="w-full py-4 border border-white/20 rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-white/5 transition-colors">View Dashboard</button>
                  </div>
                </div>
              ) : (
                <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="card p-10 bg-white shadow-2xl shadow-stone-200">
                  <div className="flex items-center justify-between mb-8">
                    <h3 className="text-2xl font-serif font-bold">Product Promotion Form</h3>
                    <button onClick={() => setIsAddingProduct(false)} className="text-stone-400 hover:text-brand-dark"><LogOut className="w-5 h-5" /></button>
                  </div>
                  <form onSubmit={handleAddProduct} className="space-y-6">
                    <div className="grid md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">Company Name</label>
                        <input required value={newProduct.companyName} onChange={e => setNewProduct({...newProduct, companyName: e.target.value})} className="w-full px-4 py-3 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-gold/20" placeholder="e.g. Aura Fashion" />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">Product Name</label>
                        <input required value={newProduct.productName} onChange={e => setNewProduct({...newProduct, productName: e.target.value})} className="w-full px-4 py-3 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-gold/20" placeholder="e.g. Silk Evening Gown" />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">Company Description</label>
                      <textarea required value={newProduct.companyDescription} onChange={e => setNewProduct({...newProduct, companyDescription: e.target.value})} className="w-full px-4 py-3 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-gold/20 h-24" placeholder="Briefly describe your brand's mission..." />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">Product Description</label>
                      <textarea required value={newProduct.productDescription} onChange={e => setNewProduct({...newProduct, productDescription: e.target.value})} className="w-full px-4 py-3 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-gold/20 h-24" placeholder="What makes this product special?" />
                    </div>
                    <div className="grid md:grid-cols-3 gap-6">
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">Price ($)</label>
                        <input type="number" required value={newProduct.price} onChange={e => setNewProduct({...newProduct, price: parseFloat(e.target.value)})} className="w-full px-4 py-3 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-gold/20" />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">Promotion Fee ($)</label>
                        <input type="number" required value={newProduct.promotionFee} onChange={e => setNewProduct({...newProduct, promotionFee: parseFloat(e.target.value)})} className="w-full px-4 py-3 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-gold/20" />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">Category</label>
                        <select value={newProduct.category} onChange={e => setNewProduct({...newProduct, category: e.target.value as any})} className="w-full px-4 py-3 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-gold/20">
                          <option>Fashion</option>
                          <option>Beauty</option>
                          <option>Jewelry</option>
                        </select>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">Image URL</label>
                      <input required value={newProduct.imageUrl} onChange={e => setNewProduct({...newProduct, imageUrl: e.target.value})} className="w-full px-4 py-3 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-gold/20" placeholder="https://..." />
                    </div>
                    <button type="submit" className="btn-primary w-full py-5 text-lg shadow-xl shadow-brand-dark/10">Submit for Promotion</button>
                  </form>
                </motion.div>
              )}
            </motion.div>
          )}

          {activeSection === 'library' && (
            <motion.div key="library" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="space-y-12">
              <div className="flex items-center justify-between">
                <h2 className="text-4xl font-serif font-bold">Style <span className="italic text-brand-gold">& Beauty</span> Archives</h2>
                <p className="text-stone-400 text-sm">{savedOutfits.length + savedSkinAnalyses.length} Blueprints Saved</p>
              </div>

              {/* Outfits Section */}
              <div className="space-y-6">
                <h3 className="text-xl font-serif font-bold">Outfit Blueprints</h3>
                {savedOutfits.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                    {savedOutfits.map((o) => (
                      <div key={o.id} className="card group overflow-hidden p-0">
                        <div className="aspect-square relative">
                          <img src={o.imageUrl} alt={o.type} className="w-full h-full object-cover" />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <button onClick={() => o.id && deleteDoc(doc(db, 'outfits', o.id))} className="p-3 bg-white rounded-full text-red-500 hover:scale-110 transition-transform"><Trash2 /></button>
                          </div>
                        </div>
                        <div className="p-6">
                          <span className="text-[10px] font-bold text-brand-gold uppercase tracking-widest">{o.type}</span>
                          <p className="text-stone-600 text-sm mt-2 line-clamp-2">{o.description}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-stone-400 text-sm italic">No outfit blueprints saved yet.</p>
                )}
              </div>

              {/* Skin Analysis Section */}
              <div className="space-y-6">
                <h3 className="text-xl font-serif font-bold">Skin Health Reports</h3>
                {savedSkinAnalyses.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                    {savedSkinAnalyses.map((s) => (
                      <div key={s.id} className="card group overflow-hidden p-0">
                        <div className="aspect-video relative">
                          {s.imageUrl && <img src={s.imageUrl} alt={s.type} className="w-full h-full object-cover" />}
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <button onClick={() => s.id && deleteDoc(doc(db, 'skinAnalyses', s.id))} className="p-3 bg-white rounded-full text-red-500 hover:scale-110 transition-transform"><Trash2 /></button>
                          </div>
                        </div>
                        <div className="p-6">
                          <span className="text-[10px] font-bold text-brand-gold uppercase tracking-widest">{s.type} SKIN</span>
                          <div className="flex flex-wrap gap-1 mt-2">
                            {s.concerns.slice(0, 2).map((c, i) => <span key={i} className="text-[8px] px-2 py-0.5 bg-stone-50 rounded-full">{c}</span>)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-stone-400 text-sm italic">No skin health reports saved yet.</p>
                )}
              </div>
            </motion.div>
          )}

          {activeSection === 'profile' && (
            <motion.div key="profile" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="max-w-2xl mx-auto space-y-8">
              <div className="card text-center py-12">
                <div className="w-24 h-24 bg-stone-100 rounded-full mx-auto mb-6 flex items-center justify-center overflow-hidden">
                  {user?.photoURL ? <img src={user.photoURL} alt="User" /> : <User className="w-12 h-12 text-stone-300" />}
                </div>
                <h2 className="text-3xl font-serif font-bold">{user?.displayName || 'Style Enthusiast'}</h2>
                <p className="text-stone-400 mb-8">{user?.email || 'Guest User'}</p>
                
                <div className="grid grid-cols-2 gap-4 max-w-sm mx-auto">
                  <div className="p-4 bg-stone-50 rounded-2xl">
                    <p className="text-2xl font-serif font-bold">{savedOutfits.length}</p>
                    <p className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">Looks Saved</p>
                  </div>
                  <div className="p-4 bg-stone-50 rounded-2xl">
                    <p className="text-2xl font-serif font-bold">{isPro ? 'Pro' : 'Free'}</p>
                    <p className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">Account Type</p>
                  </div>
                </div>
              </div>

              {!isPro && (
                <div className="card bg-brand-dark text-white p-8 overflow-hidden relative">
                  <div className="relative z-10">
                    <h3 className="text-2xl font-serif font-bold mb-2">Unlock Lumina Pro</h3>
                    <p className="text-stone-400 text-sm mb-6 max-w-xs">Unlimited skin analysis, high-res outfit generation, and exclusive partner discounts.</p>
                    <button onClick={handleUpgrade} className="px-6 py-3 bg-brand-gold text-brand-dark rounded-xl font-bold text-xs tracking-widest uppercase">Upgrade Now</button>
                  </div>
                  <Star className="absolute -right-8 -bottom-8 w-48 h-48 text-white/5 rotate-12" />
                </div>
              )}

              {isConfigValid ? (
                <button onClick={handleLogout} className="w-full py-4 border border-stone-200 rounded-2xl text-stone-500 font-bold text-xs tracking-widest uppercase hover:bg-stone-100 transition-colors">Sign Out</button>
              ) : (
                <button onClick={handleLogin} className="w-full py-4 bg-brand-dark text-white rounded-2xl font-bold text-xs tracking-widest uppercase">Sign In with Google</button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Product Details Modal */}
      <AnimatePresence>
        {selectedProduct && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }} 
            className="fixed inset-0 bg-brand-dark/60 backdrop-blur-sm z-[100] flex items-center justify-center p-6"
            onClick={() => setSelectedProduct(null)}
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }} 
              animate={{ scale: 1, y: 0 }} 
              exit={{ scale: 0.9, y: 20 }} 
              className="bg-white rounded-[3rem] max-w-4xl w-full overflow-hidden shadow-2xl flex flex-col md:flex-row"
              onClick={e => e.stopPropagation()}
            >
              <div className="md:w-1/2 aspect-square md:aspect-auto bg-stone-100">
                <img src={selectedProduct.imageUrl} alt={(selectedProduct as any).name || (selectedProduct as any).productName} className="w-full h-full object-cover" />
              </div>
              <div className="md:w-1/2 p-10 space-y-8 overflow-y-auto max-h-[80vh] md:max-h-none">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-brand-gold uppercase tracking-widest">{(selectedProduct as any).brand || (selectedProduct as any).companyName}</span>
                    <button onClick={() => setSelectedProduct(null)} className="p-2 hover:bg-stone-50 rounded-full transition-colors"><LogOut className="w-5 h-5 text-stone-300" /></button>
                  </div>
                  <h3 className="text-4xl font-serif font-bold">{(selectedProduct as any).name || (selectedProduct as any).productName}</h3>
                  <p className="text-2xl font-bold text-brand-dark">{(selectedProduct as any).price}</p>
                </div>

                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-stone-400 uppercase tracking-widest">Product Details</h4>
                  <p className="text-stone-600 leading-relaxed">{(selectedProduct as any).description || (selectedProduct as any).productDescription || "No detailed description available."}</p>
                </div>

                <div className="space-y-4 p-6 bg-stone-50 rounded-3xl border border-stone-100">
                  <h4 className="text-xs font-bold text-stone-400 uppercase tracking-widest">About the Company</h4>
                  <p className="text-stone-600 text-sm italic leading-relaxed">{(selectedProduct as any).companyDescription || "A trusted Lumina partner brand."}</p>
                </div>

                <button className="btn-primary w-full py-5 text-lg flex items-center justify-center gap-2">
                  <ShoppingBag size={20} /> Shop Now
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Camera Overlay */}
      <AnimatePresence>
        {showCamera && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black z-[100] flex flex-col">
            <div className="flex-1 relative">
              <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
              <div className="absolute inset-0 border-[40px] border-black/40 pointer-events-none">
                <div className="w-full h-full border-2 border-white/20 rounded-[4rem]" />
              </div>
            </div>
            <div className="h-48 bg-black flex items-center justify-center gap-12">
              <button onClick={() => setShowCamera(false)} className="text-white/60 hover:text-white transition-colors">Cancel</button>
              <button onClick={() => captureImage(activeSection === 'stylist' ? 'face' : 'skin')} className="w-20 h-20 bg-white rounded-full border-8 border-white/20 active:scale-90 transition-transform" />
              <div className="w-12" /> {/* Spacer */}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
}

function NavButton({ active, onClick, icon, label }: { active: boolean, onClick: () => void, icon: React.ReactNode, label: string }) {
  return (
    <button onClick={onClick} className={`flex flex-col items-center gap-1 transition-all ${active ? 'text-brand-dark' : 'text-stone-400 hover:text-stone-600'}`}>
      <div className={`p-2 rounded-xl transition-all ${active ? 'bg-brand-rose' : ''}`}>
        {icon}
      </div>
      <span className="text-[10px] font-bold uppercase tracking-widest">{label}</span>
    </button>
  );
}

function UploadCard({ label, image, onUpload, onClear, isCamera, onCameraClick, fullWidth }: any) {
  return (
    <div className={`space-y-3 ${fullWidth ? 'w-full' : ''}`}>
      <label className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">{label}</label>
      <div className={`relative ${fullWidth ? 'aspect-video' : 'aspect-[4/5]'} bg-white rounded-[2rem] border-2 border-dashed border-stone-100 overflow-hidden group`}>
        {image ? (
          <>
            <img src={image} alt="Upload" className="w-full h-full object-cover" />
            <button onClick={onClear} className="absolute top-4 right-4 p-2 bg-white/90 backdrop-blur rounded-full shadow-lg opacity-0 group-hover:opacity-100 transition-opacity"><Trash2 className="w-4 h-4 text-red-500" /></button>
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
            <label className="flex flex-col items-center cursor-pointer hover:scale-105 transition-transform">
              <div className="w-12 h-12 bg-stone-50 rounded-full flex items-center justify-center mb-2"><Upload className="w-5 h-5 text-stone-300" /></div>
              <span className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">Upload</span>
              <input type="file" className="hidden" accept="image/*" onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  const reader = new FileReader();
                  reader.onloadend = () => onUpload(reader.result as string);
                  reader.readAsDataURL(file);
                }
              }} />
            </label>
            {isCamera && (
              <button onClick={onCameraClick} className="flex flex-col items-center hover:scale-105 transition-transform">
                <div className="w-12 h-12 bg-stone-50 rounded-full flex items-center justify-center mb-2"><Camera className="w-5 h-5 text-stone-300" /></div>
                <span className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">Camera</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function OutfitCard({ outfit, index }: { outfit: Outfit, index: number }) {
  return (
    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: index * 0.1 }} className="card flex flex-col md:flex-row gap-6 p-4">
      <div className="w-full md:w-32 aspect-square rounded-2xl overflow-hidden shrink-0">
        <img src={outfit.imageUrl} alt={outfit.type} className="w-full h-full object-cover" />
      </div>
      <div className="flex-1 space-y-2">
        <span className="text-[10px] font-bold text-brand-gold uppercase tracking-widest">{outfit.type}</span>
        <h4 className="text-lg font-serif font-bold">The {outfit.type} Blueprint</h4>
        <p className="text-stone-500 text-xs leading-relaxed">{outfit.description}</p>
        <div className="pt-2 flex items-start gap-2">
          <Gem className="w-4 h-4 text-stone-300 shrink-0 mt-0.5" />
          <p className="text-[10px] text-stone-400 italic">{outfit.jewelrySuggestions}</p>
        </div>
      </div>
    </motion.div>
  );
}

function ProductCard({ product, large, onClick }: { product: Product, large?: boolean, onClick?: () => void }) {
  return (
    <motion.div 
      whileHover={{ y: -5 }}
      onClick={onClick}
      className={`card group cursor-pointer ${large ? '' : 'p-3'} transition-all hover:shadow-2xl hover:shadow-stone-200`}
    >
      <div className="aspect-square rounded-2xl overflow-hidden mb-4 relative">
        <img src={product.imageUrl} alt={product.name} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" />
        {product.isPromoted && (
          <div className="absolute top-3 left-3 px-3 py-1 bg-white/90 backdrop-blur rounded-full text-[8px] font-bold tracking-widest uppercase shadow-sm">Promoted</div>
        )}
        <button className="absolute bottom-3 right-3 w-10 h-10 bg-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all shadow-lg hover:scale-110"><Heart className="w-5 h-5" /></button>
      </div>
      <div className={large ? 'px-2 pb-2' : ''}>
        <p className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">{product.brand}</p>
        <h5 className={`${large ? 'text-lg' : 'text-sm'} font-serif font-bold mb-1`}>{product.name}</h5>
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold">{product.price}</span>
          <button className="text-[10px] font-bold text-brand-gold flex items-center gap-1 hover:gap-2 transition-all uppercase tracking-widest">Details <ExternalLink size={10} /></button>
        </div>
      </div>
    </motion.div>
  );
}
