import { useState, ChangeEvent, useRef, useEffect, useCallback, useMemo } from 'react';
import { Stage, Layer, Rect, Image as KonvaImage, Transformer, Text, Group } from 'react-konva';
import useImage from 'use-image';
import * as htmlToImage from 'html-to-image';
import html2canvas from 'html2canvas';
import { QuoteResult, Product, CalculatedItem } from '../types';
import { useAuth } from '../AuthContext';
import { Calculator, Image as ImageIcon, Type, Package, PlusCircle, Trash2, BookOpen, Settings, Eye, EyeOff, History, Download, AlertCircle } from 'lucide-react';
import { manufacturers as defaultManufacturers } from '../data/manufacturersData';

interface SavedQuote {
  id: string;
  timestamp: number;
  name: string;
  items: CalculatedItem[];
  totalPrice: number;
  totalLength?: number;
  totalArea?: number;
  totalPieces?: number;
  contentImage?: string;
}

const DraggableRect = ({ shapeProps, isSelected, onSelect, onChange, onDelete }: any) => {
  const shapeRef = useRef<any>(null);
  const trRef = useRef<any>(null);

  useEffect(() => {
    if (isSelected) {
      trRef.current.nodes([shapeRef.current]);
      trRef.current.getLayer().batchDraw();
    }
  }, [isSelected]);

  const getFillColor = (type: string) => {
    switch (type) {
      case 'logo': return 'rgba(245, 158, 11, 0.25)'; // Amber
      case 'english': return 'rgba(16, 185, 129, 0.25)'; // Emerald
      case 'chinese': return 'rgba(239, 68, 68, 0.15)'; // Red
      case 'unassigned': default: return 'transparent'; // No background
    }
  };

  return (
    <>
      <Group>
        <Rect
          ref={shapeRef}
          {...shapeProps}
          draggable
          fill={getFillColor(shapeProps.type)}
          stroke={isSelected ? "blue" : (shapeProps.isLocked ? "blue" : "red")}
          strokeWidth={isSelected || shapeProps.isLocked ? 2 : 1.2}
          onMouseDown={(e) => onSelect(e)}
          onTouchStart={(e) => onSelect(e)}
          onDblClick={onDelete}
          onDblTap={onDelete}
          onDragStart={(e) => {
            // Only allow left mouse button (button 0) for dragging
            if (e.evt && e.evt.button !== 0) {
              e.target.stopDrag();
            }
          }}
          onDragEnd={(e) => onChange({ ...shapeProps, x: e.target.x(), y: e.target.y() })}
          onTransformEnd={() => {
              const node = shapeRef.current;
              const scaleX = node.scaleX();
              const scaleY = node.scaleY();
              node.scaleX(1);
              node.scaleY(1);
              onChange({
                  ...shapeProps,
                  x: node.x(),
                  y: node.y(),
                  width: Math.max(5, node.width() * scaleX),
                  height: Math.max(5, node.height() * scaleY),
              });
          }}
        />
        {shapeProps.isLocked && (
          <Rect
            x={shapeProps.x + shapeProps.width - 24}
            y={shapeProps.y + shapeProps.height - 24}
            width={24}
            height={24}
            fill="#00A1FF"
            cornerRadius={4}
            listening={false}
          />
        )}
        {shapeProps.isLocked && (
          <Text
            x={shapeProps.x + shapeProps.width - 24}
            y={shapeProps.y + shapeProps.height - 21}
            width={24}
            align="center"
            text="🔒"
            fontSize={14}
            fill="white"
            listening={false}
          />
        )}
      </Group>
      {isSelected && (
        <Transformer
          ref={trRef}
          boundBoxFunc={(oldBox, newBox) => {
            if (newBox.width < 5 || newBox.height < 5) return oldBox;
            return newBox;
          }}
        />
      )}
    </>
  );
};

export default function QuoteCalculator({ view = 'quote' }: { view?: 'quote' | 'ai' }) {
  const { currentManufacturer, updateManufacturer } = useAuth();
  const products = currentManufacturer?.products || defaultManufacturers[0].products;
  const [customApiKey, setCustomApiKey] = useState(localStorage.getItem('viva_api_key') || '');
  const apiKey = customApiKey;
  const apiUrl = currentManufacturer?.apiUrl || 'https://api.vivaapi.cn/v1/chat/completions';
  const [result, setResult] = useState<QuoteResult | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [rawImgObj, setRawImgObj] = useState<HTMLImageElement | null>(null);
  const [imgElement] = useImage(image || 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'anonymous');
  const [rects, setRects] = useState<any[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectionBox, setSelectionBox] = useState({startX: 0, startY: 0, x: 0, y: 0, width: 0, height: 0, visible: false});
  const selectedId = selectedIds.length > 0 ? selectedIds[0] : null;
  const [clipboard, setClipboard] = useState<any | null>(null);
  const [imageSize, setImageSize] = useState({ width: 800, height: 500 });
  const [zoom, setZoom] = useState(1);
  const [actualHeight, setActualHeight] = useState<number>(0);
  const [referenceId, setReferenceId] = useState<string | null>(null);
  const [status, setStatus] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [showRequirements, setShowRequirements] = useState(false);
  const [showLegend, setShowLegend] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  const [savedQuotes, setSavedQuotes] = useState<SavedQuote[]>(() => {
    const saved = localStorage.getItem('viva_quotes_history');
    return saved ? JSON.parse(saved) : [];
  });
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  const [calcError, setCalcError] = useState<string | null>(null);

  // Clear calculation error when selection changes
  useEffect(() => {
    setCalcError(null);
  }, [selectedIds]);

  const [markType, setMarkType] = useState('chinese');
  const [markProduct, setMarkProduct] = useState(products[0].id);

  const availableAddons = useMemo(() => {
    const product = products.find(p => p.id === markProduct);
    return product ? product.addons.map(a => a.name) : [];
  }, [products, markProduct]);

  const [markAddon, setMarkAddon] = useState(availableAddons[0] || '');

  useEffect(() => {
    if (availableAddons.length > 0 && !availableAddons.includes(markAddon)) {
      setMarkAddon(availableAddons[0]);
    } else if (availableAddons.length === 0) {
      setMarkAddon('');
    }
  }, [availableAddons, markAddon]);

  const mentionRef = useRef<HTMLDivElement>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2000);
  }, []);

  // Infinite Canvas State
  const [stagePos, setStagePos] = useState({ x: 0, y: 0 });
  const [containerSize, setContainerSize] = useState({ width: 800, height: 600 });
  const [isPanning, setIsPanning] = useState(false);
  const [isCanvasSelected, setIsCanvasSelected] = useState(false);
  const lastMousePos = useRef({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const currentTableRef = useRef<HTMLDivElement>(null);

  const centerImage = useCallback(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const margin = 60;
    const scale = Math.min(
      (container.clientWidth - margin) / imageSize.width,
      (container.clientHeight - margin) / imageSize.height
    );
    const clampedScale = Math.max(0.1, Math.min(scale, 10));
    setZoom(clampedScale);
    setStagePos({
      x: (container.clientWidth - imageSize.width * clampedScale) / 2,
      y: (container.clientHeight - imageSize.height * clampedScale) / 2
    });
  }, [imageSize]);

  useEffect(() => {
    if (image && view === 'quote') {
      const timer = setTimeout(centerImage, 100);
      return () => clearTimeout(timer);
    }
  }, [image, centerImage, view]);

  useEffect(() => {
    if (!containerRef.current || view !== 'quote') return;
    const observer = new ResizeObserver((entries) => {
      for (let entry of entries) {
        setContainerSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height
        });
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [image, view]);

  // Image Generation State
  const [imagePrompt, setImagePrompt] = useState('');
  const [isOptimizingPrompt, setIsOptimizingPrompt] = useState(false);
  const [showMentions, setShowMentions] = useState(false);
  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionSelectedIndex, setMentionSelectedIndex] = useState(0);
  const [mentionCursorPos, setMentionCursorPos] = useState(0);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [generatedImageUrl, setGeneratedImageUrl] = useState<string | null>(null);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [referenceImages, setReferenceImages] = useState<{ url: string, mimeType: string, productName?: string }[]>([]);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [selectedImageModel, setSelectedImageModel] = useState<'gemini-3.1-flash-image-preview' | 'gemini-3-pro-image-preview' | 'doubao-seedream-5-0-260128'>('gemini-3.1-flash-image-preview');
  const [imageQuality, setImageQuality] = useState<'1K' | '2K' | '3K' | '4K'>('1K');
  const [aspectRatio, setAspectRatio] = useState('1:1');
  const [generationCount, setGenerationCount] = useState(1);
  const [historyImages, setHistoryImages] = useState<{ url: string, prompt: string, timestamp: number }[]>([]);
  const [viewedPrompt, setViewedPrompt] = useState<string | null>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);

  // Auto-resize textarea when prompt changes
  useEffect(() => {
    if (promptRef.current) {
      promptRef.current.style.height = 'auto';
      promptRef.current.style.height = `${promptRef.current.scrollHeight}px`;
    }
  }, [imagePrompt]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (mentionRef.current && !mentionRef.current.contains(event.target as Node)) {
        setShowMentions(false);
      }
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsCanvasSelected(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showMentions]);

  // Sync reference images with mentions in the prompt
  useEffect(() => {
    setReferenceImages(prev => {
      // Only filter if there are actually mention images
      if (!prev.some(img => img.productName)) return prev;
      
      const next = prev.filter(img => {
        if (!img.productName) return true;
        return imagePrompt.includes(img.productName);
      });
      
      // Prevent unnecessary re-renders if nothing changed
      return next.length === prev.length ? prev : next;
    });
  }, [imagePrompt]);

  const handleDownloadImage = (url: string) => {
    const link = document.createElement('a');
    link.download = `AI效果图_${new Date().getTime()}.png`;
    link.href = url;
    link.click();
  };

  const removeHistoryImage = (url: string) => {
    setHistoryImages(prev => prev.filter(img => img.url !== url));
    if (generatedImageUrl === url) {
      setGeneratedImageUrl(null);
    }
  };

  // Scroll selected mention into view
  useEffect(() => {
    if (showMentions && mentionRef.current) {
      const buttons = mentionRef.current.querySelectorAll('button');
      const selectedElement = buttons[mentionSelectedIndex];
      if (selectedElement) {
        selectedElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }
  }, [mentionSelectedIndex, showMentions]);

  const commonAspectRatios = [
    { label: '1:1', value: '1:1' },
    { label: '2:3', value: '2:3' },
    { label: '3:2', value: '3:2' },
    { label: '3:4', value: '3:4' },
    { label: '4:3', value: '4:3' },
    { label: '4:5', value: '4:5' },
    { label: '5:4', value: '5:4' },
    { label: '9:16', value: '9:16' },
    { label: '16:9', value: '16:9' },
    { label: '21:9', value: '21:9' },
  ];

  const flashOnlyAspectRatios = [
    { label: '1:4', value: '1:4' },
    { label: '4:1', value: '4:1' },
    { label: '1:8', value: '1:8' },
    { label: '8:1', value: '8:1' },
  ];

  const seedreamAspectRatios = commonAspectRatios.filter(r => r.value !== '4:5' && r.value !== '5:4');

  const allAspectRatios = selectedImageModel === 'doubao-seedream-5-0-260128'
    ? seedreamAspectRatios
    : selectedImageModel === 'gemini-3.1-flash-image-preview' 
      ? [...commonAspectRatios, ...flashOnlyAspectRatios] 
      : commonAspectRatios;

  // Handle model change to reset unsupported quality/aspect ratio
  useEffect(() => {
    if (selectedImageModel === 'doubao-seedream-5-0-260128') {
      if (imageQuality !== '2K' && imageQuality !== '3K') {
        setImageQuality('2K');
      }
      if (aspectRatio === '4:5' || aspectRatio === '5:4' || flashOnlyAspectRatios.some(r => r.value === aspectRatio)) {
        setAspectRatio('1:1');
      }
    } else {
      if (imageQuality === '3K') {
        setImageQuality('2K');
      }
      if (selectedImageModel === 'gemini-3-pro-image-preview' && flashOnlyAspectRatios.some(r => r.value === aspectRatio)) {
        setAspectRatio('1:1');
      }
    }
  }, [selectedImageModel]);

  const handlePromptChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setImagePrompt(value);
    
    // Handle @ mentions
    const cursorPosition = e.target.selectionStart;
    const textBeforeCursor = value.slice(0, cursorPosition);
    const match = textBeforeCursor.match(/@([^\s@]*)$/);
    
    if (match) {
      setShowMentions(true);
      setMentionQuery(match[1]);
      setMentionSelectedIndex(0);
      setMentionCursorPos(cursorPosition);
    } else {
      setShowMentions(false);
    }
  };

  const insertMention = (productName: string) => {
    const textBeforeMention = imagePrompt.slice(0, mentionCursorPos - mentionQuery.length - 1);
    const textAfterMention = imagePrompt.slice(mentionCursorPos);
    
    const newPrompt = `${textBeforeMention}@${productName} ${textAfterMention}`;
    setImagePrompt(newPrompt);
    setShowMentions(false);
    
    // Check if product has an image and add it to reference images
    const product = products.find(p => p.name === productName);
    if (product && product.image) {
      // Check if already in reference images
      if (!referenceImages.some(img => img.productName === productName)) {
        // Fetch image and convert to base64
        fetch(product.image)
          .then(res => res.blob())
          .then(blob => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const base64data = reader.result as string;
              // Extract mime type
              const mimeTypeMatch = base64data.match(/^data:(image\/[a-zA-Z+]+);base64,/);
              const mimeType = mimeTypeMatch ? mimeTypeMatch[1] : 'image/jpeg';
              
              setReferenceImages(prev => [...prev, { 
                url: base64data, 
                mimeType,
                productName 
              }]);
            };
            reader.readAsDataURL(blob);
          })
          .catch(err => console.error("Failed to load product image for reference:", err));
      }
    }
    
    // Focus back on textarea
    if (promptRef.current) {
      promptRef.current.focus();
    }
  };

  const handlePromptKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (showMentions) {
      const filteredProducts = products.filter(p => p.name.toLowerCase().includes(mentionQuery.toLowerCase()));
      
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setMentionSelectedIndex(prev => (prev + 1) % filteredProducts.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMentionSelectedIndex(prev => (prev - 1 + filteredProducts.length) % filteredProducts.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (filteredProducts.length > 0) {
          insertMention(filteredProducts[mentionSelectedIndex].name);
        }
      } else if (e.key === 'Escape') {
        setShowMentions(false);
      }
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      generateImage();
    }
  };

  const handleReferenceImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64data = reader.result as string;
        setReferenceImages(prev => [...prev, { 
          url: base64data, 
          mimeType: file.type 
        }]);
      };
      reader.readAsDataURL(file);
    }
  };

  const removeReferenceImage = (index: number) => {
    setReferenceImages(prev => prev.filter((_, i) => i !== index));
  };

  const optimizePrompt = async () => {
    if (!imagePrompt.trim()) return;

    setIsOptimizingPrompt(true);
    
    // Ordered models for fallback: Preferred -> Spares -> Final fallback
    const models = [
      "gemini-3.1-flash-lite-preview",
      "gpt-5.4-mini",
      "gpt-5.4-nano",
      "grok-4-fast",
      "gemini-3-flash-preview"
    ];

    let lastError: any = null;
    let success = false;

    for (const modelName of models) {
      try {
        if (!apiKey) {
          alert('请在左上角设置中输入API Key。');
          setIsOptimizingPrompt(false);
          return;
        }

        const response = await fetch(apiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
          },
          body: JSON.stringify({
            model: modelName,
            messages: [
              {
                role: 'user',
                content: `你是一个专业的广告行业提示词专家。请将以下用户输入的描述优化成一段详细的、充满艺术感的、适合AI生图模型（如Imagen或Gemini Image）的中文提示词。
                用户输入：${imagePrompt}
                要求：
                1. 包含光影、材质、构图、风格等细节。
                2. 针对广告效果图进行优化，使其看起来高端、专业。
                3. 如果用户输入中包含了以 "@" 开头的产品名称（如 @不锈钢发光字），此部分必须原样保留。
                4. 只返回优化后的中文提示词，不要有任何解释。`
              }
            ]
          })
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData.error?.message || `模型 ${modelName} 请求失败: ${response.statusText}`);
        }

        const data = await response.json();
        const optimizedText = data.choices[0].message.content;
        
        if (optimizedText) {
          setImagePrompt(optimizedText.trim());
          success = true;
          break; // Exit loop on success
        }
      } catch (error) {
        console.warn(`Attempt with ${modelName} failed:`, error);
        lastError = error;
        // Continue to next model
      }
    }

    if (!success) {
      console.error('All prompt optimization attempts failed:', lastError);
      alert('提示词优化失败，所有备用模型均无法连接，请检查网络或 API Key');
    }
    
    setIsOptimizingPrompt(false);
  };

  const abortControllerRef = useRef<AbortController | null>(null);

  const generateImage = async () => {
    if (!imagePrompt.trim()) return;

    setIsGeneratingImage(true);
    setGeneratedImageUrl(null);
    setGenerationError(null);
    abortControllerRef.current = new AbortController();
    try {
      if (!apiKey) {
        setGenerationError('请在左上角设置中输入API Key。');
        setIsGeneratingImage(false);
        return;
      }
      // Extract base URL from apiUrl (e.g., https://www.vivaapi.cn/v1/chat/completions -> https://www.vivaapi.cn)
      const baseUrl = apiUrl.split('/v1')[0];
      let endpoint = '';
      let requestBody: any = {};
      let headers: any = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      };

      const parts: any[] = [{ text: imagePrompt }];
      
      // Handle @Product mentions - only fetch if not already in referenceImages
      const mentionedProducts = products.filter(p => 
        imagePrompt.includes(`@${p.name}`) && 
        !referenceImages.some(img => img.productName === p.name)
      );
      const mentionedImages: any[] = [];
      
      for (const p of mentionedProducts) {
        try {
          const response = await fetch(p.image, { signal: abortControllerRef.current?.signal });
          const blob = await response.blob();
          const base64 = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
            reader.readAsDataURL(blob);
          });
          mentionedImages.push({
            inline_data: {
              data: base64,
              mime_type: 'image/png'
            }
          });
        } catch (e: any) {
          if (e.name !== 'AbortError') {
            console.error(`Failed to fetch image for @${p.name}:`, e);
          }
        }
      }

      if (selectedImageModel === 'doubao-seedream-5-0-260128') {
        endpoint = `${baseUrl}/v1/images/generations`;
        
        const allRefs = [
          ...referenceImages.map(img => img.url), 
          ...mentionedImages.map(img => `data:${img.inline_data.mime_type};base64,${img.inline_data.data}`)
        ];

        requestBody = {
          model: selectedImageModel,
          prompt: imagePrompt,
          n: 1,
          response_format: "b64_json",
          size: aspectRatio,
          aspect_ratio: aspectRatio,
          quality: imageQuality
        };

        if (allRefs.length > 0) {
          requestBody.image = allRefs[0];
          requestBody.images = allRefs;
        }
      } else {
        endpoint = `${baseUrl}/v1beta/models/${selectedImageModel}:generateContent?key=${apiKey}`;
        
        // Add reference images with labels in the prompt if needed
        const mappingPrompt = (referenceImages.length > 0 || mentionedImages.length > 0)
          ? `\n\nReference Images provided:\n${[...referenceImages, ...mentionedImages].map((_, i) => `图${i+1}: Image ${i+1}`).join('\n')}`
          : '';
          
        parts[0].text += mappingPrompt;

        referenceImages.forEach((img) => {
          parts.push({
            inline_data: {
              data: img.url.split(',')[1],
              mime_type: img.mimeType,
            },
          });
        });
        
        // Add mentioned product images
        mentionedImages.forEach(img => parts.push(img));

        requestBody = {
          contents: [
            {
              role: "user",
              parts: parts
            }
          ],
          generationConfig: {
            responseModalities: ["image"],
            candidateCount: 1,
            imageConfig: {
              aspectRatio: aspectRatio,
              imageSize: imageQuality
            }
          }
        };
      }

      const apiResponse = await fetch(endpoint, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(requestBody),
        signal: abortControllerRef.current?.signal
      });

      if (!apiResponse.ok) {
        const errorData = await apiResponse.json().catch(() => ({}));
        throw new Error(errorData.error?.message || `API 请求失败: ${apiResponse.statusText}`);
      }

      const responseData = await apiResponse.json();
      
      let foundImage = false;

      if (selectedImageModel === 'doubao-seedream-5-0-260128') {
        if (responseData.error) {
          throw new Error(responseData.error.message || JSON.stringify(responseData.error));
        }
        
        const data = Array.isArray(responseData.data) ? responseData.data : 
                     (Array.isArray(responseData.images) ? responseData.images : 
                     (responseData.data?.image_urls ? responseData.data.image_urls.map((url: string) => ({url})) : [responseData]));
                     
        for (const item of data) {
          const b64 = item.b64_json || item.base64 || item.image;
          const url = item.url;
          
          if (b64) {
            const newUrl = b64.startsWith('data:image') ? b64 : `data:image/png;base64,${b64}`;
            if (!foundImage) {
              setGeneratedImageUrl(newUrl);
              foundImage = true;
            }
            setHistoryImages(prev => [{ url: newUrl, prompt: imagePrompt, timestamp: Date.now() + Math.random() }, ...prev]);
          } else if (url) {
            const newUrl = url;
            if (!foundImage) {
              setGeneratedImageUrl(newUrl);
              foundImage = true;
            }
            setHistoryImages(prev => [{ url: newUrl, prompt: imagePrompt, timestamp: Date.now() + Math.random() }, ...prev]);
          }
        }
        
        if (!foundImage) {
          throw new Error("API返回成功，但未能解析到图片数据。返回内容：" + JSON.stringify(responseData).substring(0, 200));
        }
      } else {
        const candidates = responseData.candidates || [];
        
        for (const candidate of candidates) {
          const responseParts = candidate?.content?.parts || [];
          for (const part of responseParts) {
            if (part.inlineData) {
              const base64EncodeString = part.inlineData.data;
              const newUrl = `data:image/png;base64,${base64EncodeString}`;
              if (!foundImage) {
                setGeneratedImageUrl(newUrl);
                foundImage = true;
              }
              setHistoryImages(prev => [{ url: newUrl, prompt: imagePrompt, timestamp: Date.now() + Math.random() }, ...prev]);
            }
          }
        }
        
        if (!foundImage && candidates[0]?.content?.text) {
            console.log("Model returned text instead of image:", candidates[0].content.text);
            setGenerationError("模型返回了文字而不是图片，可能是提示词触发了安全过滤。");
        }
      }
    } catch (error: any) {
      if (error.name === 'AbortError') {
        console.log('Generation aborted by user');
        setGenerationError('生成已取消');
      } else {
        console.error('Image generation failed:', error);
        setGenerationError(error.message || '生图失败，请检查网络或配置');
      }
    } finally {
      setIsGeneratingImage(false);
      abortControllerRef.current = null;
    }
  };

  const stopGeneration = () => {
    if (abortControllerRef.current) {
        abortControllerRef.current.abort();
    }
    setIsGeneratingImage(false);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'c') {
        if (selectedIds.length > 0) {
          const target = rects.find(r => r.id === selectedIds[0]);
          if (target) {
            setClipboard({ ...target });
          }
        }
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'v') {
        if (clipboard) {
          const newRect = {
            ...clipboard,
            id: `rect-${Date.now()}`,
            x: clipboard.x + 20,
            y: clipboard.y + 20
          };
          setRects(prev => [...prev, newRect]);
          setSelectedIds([newRect.id]);
        }
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') {
          return;
        }
        if (selectedIds.length > 0) {
          setRects(prev => prev.filter(r => !selectedIds.includes(r.id)));
          setSelectedIds([]);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedIds, rects, clipboard]);

  // Sync API settings if manufacturer changes
  // removed as they are now constants

  const handleWheel = (e: any) => {
    if (!isCanvasSelected) return;
    e.evt.preventDefault();
    const scaleBy = 1.1;
    const stage = e.target.getStage();
    const oldScale = stage.scaleX();
    const mousePointTo = {
      x: stage.getPointerPosition().x / oldScale - stage.x() / oldScale,
      y: stage.getPointerPosition().y / oldScale - stage.y() / oldScale,
    };

    const newScale = e.evt.deltaY < 0 ? oldScale * scaleBy : oldScale / scaleBy;
    const clampedScale = Math.max(0.1, Math.min(newScale, 5));
    
    setZoom(clampedScale);
    setStagePos({
      x: -(mousePointTo.x - stage.getPointerPosition().x / clampedScale) * clampedScale,
      y: -(mousePointTo.y - stage.getPointerPosition().y / clampedScale) * clampedScale,
    });
  };

  const handleMouseDown = (e: any) => {
    if (e.evt.button === 1) { // Middle click
      e.evt.preventDefault();
      setIsPanning(true);
      lastMousePos.current = { x: e.evt.clientX, y: e.evt.clientY };
    } else if (e.evt.button === 0) { // Left click
      // Automatically keep canvas focused when interacting
      setIsCanvasSelected(true);
      
      if (e.target === e.target.getStage()) {
        // Start marquee selection
        const stage = e.target.getStage();
        const pos = stage.getPointerPosition();
        const stagePos = stage.position();
        const scale = stage.scaleX();
        
        const x = (pos.x - stagePos.x) / scale;
        const y = (pos.y - stagePos.y) / scale;
        
        setSelectionBox({
          startX: x,
          startY: y,
          x: x,
          y: y,
          width: 0,
          height: 0,
          visible: true
        });
        
        if (!e.evt.shiftKey) {
          setSelectedIds([]);
        }
      }
    }
  };

  const handleMouseMove = (e: any) => {
    if (isPanning) {
      e.evt.preventDefault();
      const dx = e.evt.clientX - lastMousePos.current.x;
      const dy = e.evt.clientY - lastMousePos.current.y;
      setStagePos(prev => ({ x: prev.x + dx, y: prev.y + dy }));
      lastMousePos.current = { x: e.evt.clientX, y: e.evt.clientY };
    } else if (selectionBox.visible) {
      e.evt.preventDefault();
      const stage = e.target.getStage();
      const pos = stage.getPointerPosition();
      const stagePos = stage.position();
      const scale = stage.scaleX();
      
      const x = (pos.x - stagePos.x) / scale;
      const y = (pos.y - stagePos.y) / scale;
      
      setSelectionBox(prev => ({
        ...prev,
        x: Math.min(prev.startX, x),
        y: Math.min(prev.startY, y),
        width: Math.abs(x - prev.startX),
        height: Math.abs(y - prev.startY)
      }));
    }
  };

  const handleMouseUp = (e: any) => {
    if (e.evt.button === 1) {
      setIsPanning(false);
    } else if (e.evt.button === 0 && selectionBox.visible) {
      // Finish marquee selection
      setSelectionBox(prev => ({ ...prev, visible: false }));
      
      // Find intersecting rects
      const box = selectionBox;
      const isAltKey = e.evt.altKey;
      const isShiftKey = e.evt.shiftKey;
      
      // Only select if the box has some area
      if (box.width > 2 && box.height > 2) {
        const newSelectedIds = rects.filter(r => {
          if (isAltKey) {
            // Intersect
            return !(r.x > box.x + box.width || 
                     r.x + r.width < box.x || 
                     r.y > box.y + box.height ||
                     r.y + r.height < box.y);
          } else {
            // Enclose
            return r.x >= box.x && 
                   r.y >= box.y && 
                   r.x + r.width <= box.x + box.width && 
                   r.y + r.height <= box.y + box.height;
          }
        }).map(r => r.id);
        
        if (isShiftKey) {
          setSelectedIds(prev => {
            const next = new Set(prev);
            newSelectedIds.forEach(id => {
              if (next.has(id)) {
                next.delete(id);
              } else {
                next.add(id);
              }
            });
            return Array.from(next);
          });
        } else {
          setSelectedIds(newSelectedIds);
        }
      }
    }
  };

  const handleZoomSlider = (newZoom: number) => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const oldScale = zoom;
    const center = {
      x: container.clientWidth / 2,
      y: container.clientHeight / 2,
    };
    
    const mousePointTo = {
      x: center.x / oldScale - stagePos.x / oldScale,
      y: center.y / oldScale - stagePos.y / oldScale,
    };

    setZoom(newZoom);
    setStagePos({
      x: -(mousePointTo.x - center.x / newZoom) * newZoom,
      y: -(mousePointTo.y - center.y / newZoom) * newZoom,
    });
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      
      if (file.type === 'image/svg+xml' || file.name.endsWith('.svg')) {
        const reader = new FileReader();
        reader.onload = (event) => {
          const svgText = event.target?.result as string;
          
          const parser = new DOMParser();
          const doc = parser.parseFromString(svgText, "image/svg+xml");
          const svgElement = doc.documentElement as unknown as SVGSVGElement;
          
          let originalWidth = 800;
          let originalHeight = 600;
          
          if (svgElement.hasAttribute('viewBox')) {
            const viewBox = svgElement.getAttribute('viewBox')?.split(/[\s,]+/).map(parseFloat);
            if (viewBox && viewBox.length === 4) {
              originalWidth = viewBox[2];
              originalHeight = viewBox[3];
            }
          } else if (svgElement.hasAttribute('width') && svgElement.hasAttribute('height')) {
            originalWidth = parseFloat(svgElement.getAttribute('width') || '800');
            originalHeight = parseFloat(svgElement.getAttribute('height') || '600');
          }
          
          const aspectRatio = originalWidth / originalHeight;
          const width = 800;
          const height = 800 / aspectRatio;
          setImageSize({ width, height });
          
          const blob = new Blob([svgText], { type: 'image/svg+xml' });
          const url = URL.createObjectURL(blob);
          setImage(url);

          const rawImg = new window.Image();
          rawImg.crossOrigin = "anonymous";
          rawImg.onload = () => setRawImgObj(rawImg);
          rawImg.src = url;
          
          svgElement.style.visibility = 'hidden';
          svgElement.style.position = 'absolute';
          svgElement.style.left = '0px';
          svgElement.style.top = '0px';
          svgElement.setAttribute('width', originalWidth.toString());
          svgElement.setAttribute('height', originalHeight.toString());
          document.body.appendChild(svgElement);
          
          const svgRect = svgElement.getBoundingClientRect();
          
          const newRects: any[] = [];
          const scaleX = width / originalWidth;
          const scaleY = height / originalHeight;
          
          let targetElements = Array.from(svgElement.children);
          targetElements = targetElements.filter(el => 
            !['defs', 'style', 'title', 'desc', 'metadata'].includes(el.tagName.toLowerCase())
          );

          while (targetElements.length === 1 && targetElements[0].tagName.toLowerCase() === 'g') {
            targetElements = Array.from(targetElements[0].children).filter(el => 
              !['defs', 'style', 'title', 'desc', 'metadata'].includes(el.tagName.toLowerCase())
            );
          }

          targetElements.forEach((child) => {
            try {
              const elRect = child.getBoundingClientRect();
              const bbox = {
                x: elRect.left - svgRect.left,
                y: elRect.top - svgRect.top,
                width: elRect.width,
                height: elRect.height
              };
              
              if (bbox.width > 0 && bbox.height > 0) {
                newRects.push({
                  id: Date.now().toString() + Math.random(),
                  char: child.tagName,
                  type: 'unassigned',
                  x: bbox.x * scaleX,
                  y: bbox.y * scaleY,
                  width: bbox.width * scaleX,
                  height: bbox.height * scaleY,
                  scaleX: 1,
                  scaleY: 1,
                  selectedAddons: [],
                  productId: markProduct
                });
              }
            } catch (e) {
              console.error("Error getting bbox", e);
            }
          });
          
          document.body.removeChild(svgElement);
          setRects(newRects);
          setSelectedIds([]);
          setResult(null);
          setTimeout(centerImage, 50);
          setStatus('文件解析成功！请框选元素并对其进行标记');
        };
        reader.readAsText(file);
      } else {
        alert('请上传SVG格式的文件');
      }
      e.target.value = ''; // Reset file input
    }
  };

  const addRect = () => {
      const newId = Date.now().toString();
      setRects([...rects, { id: newId, x: 50, y: 50, width: 100, height: 100, scaleX: 1, scaleY: 1, selectedAddons: [], type: 'unassigned', productId: markProduct }]);
      setSelectedIds([newId]);
  };

  const handleMarkType = () => {
    if (selectedIds.length === 0) return showToast('请先选中要标记的框');
    setRects(prev => prev.map(r => selectedIds.includes(r.id) ? { ...r, type: markType } : r));
    showToast(`已将 ${selectedIds.length} 个框标记为 ${markType === 'chinese' ? '中文' : markType === 'logo' ? 'LOGO' : '英文'}`);
  };

  const handleMarkProduct = () => {
    if (selectedIds.length === 0) return showToast('请先选中要标记的框');
    setRects(prev => prev.map(r => selectedIds.includes(r.id) ? { ...r, productId: markProduct } : r));
    const productName = products.find(p => p.id === markProduct)?.name;
    showToast(`已将 ${selectedIds.length} 个框标记为 ${productName}`);
    setStatus('请在左侧输入单个蓝色框文字的实际高度');
  };

  const handleMarkAddon = () => {
    if (selectedIds.length === 0) return showToast('请先选中要标记的框');
    if (!markAddon) return showToast('请选择增费项目');
    setRects(prev => prev.map(r => {
      if (selectedIds.includes(r.id)) {
        const newAddons = r.selectedAddons.includes(markAddon) ? r.selectedAddons : [...r.selectedAddons, markAddon];
        return { ...r, selectedAddons: newAddons };
      }
      return r;
    }));
    showToast(`已为 ${selectedIds.length} 个框添加增费：${markAddon}`);
    setStatus('请在左侧输入单个蓝色框文字的实际高度');
  };

  const handleClearMarks = () => {
    setRects(prev => prev.map(r => {
      return { ...r, type: 'unassigned', productId: products[0].id, selectedAddons: [] };
    }));
    setActualHeight(0);
    setReferenceId(null);
    setResult(null);
    setSelectedIds([]);
    setStatus('');
    setTimeout(centerImage, 50);
    showToast(`已清除所有标记并还原状态`);
  };

  const clearImage = () => {
    setImage(null);
    setRawImgObj(null);
    setRects([]);
    setSelectedIds([]);
    setActualHeight(0);
    setResult(null);
    setStatus('');
    showToast('已移除当前SVG文件');
  };

  const handleCalculateClick = () => {
    if (rects.length === 0) return alert('请先上传SVG文件或添加测量框');
    
    const unassignedCount = rects.filter(r => r.type === 'unassigned').length;
    if (unassignedCount > 0) {
      return alert(`还有 ${unassignedCount} 个元素未标注类型，请先手动标注。`);
    }

    if (selectedIds.length !== 1) {
      setCalcError('请选择具体的一个字让其变为蓝色框，请勿多选');
      return;
    }

    const selected = rects.find(r => r.id === selectedId);
    if (!selected || actualHeight <= 0) return alert('请先在图中选中一个框，并输入它的实际高度(cm)');
    
    setReferenceId(selectedId);
    calculateWithRef(selectedId); 
  };

  const calculateWithRef = useCallback((refIdToUse: string | null = referenceId) => {
    if (rects.length === 0) return;
    
    const unassignedCount = rects.filter(r => r.type === 'unassigned').length;
    if (unassignedCount > 0) return;

    if (!refIdToUse) return;

    setCalcError(null);
    const selected = rects.find(r => r.id === refIdToUse);
    if (!selected || actualHeight <= 0) return;
    
    setStatus('计算完成！');
    
    const k = actualHeight / selected.height;
    const process: string[] = [];
    
    const mandatoryAddonNames = ["电源"];

    // 2. Power Supply Estimation
    let powerSupplyCount = 0;
    let totalEstimatedPower = 0;
    
    // Pass 1: Dimensions and Power
    const tempItems = rects.map(r => {
        const itemProduct = products.find(p => p.id === r.productId) || products[0];
        const isLuminous = itemProduct.name.includes('发光');
        const isBackLit = itemProduct.name.includes('背发光');
        
        const w = r.width * k;
        const h = r.height * k;
        const area = (w / 100) * (h / 100);
        const longerSide = Math.max(w, h);
        const shorterSide = Math.min(w, h);
        const ratio = longerSide / Math.max(shorterSide, 0.1);
        const isArea = w >= 100 && h >= 100;
        
        let pricingSide = longerSide;
        const isLongStrip = !isArea && ratio >= 10;
        if (isLongStrip) {
            if (ratio >= 20) pricingSide = longerSide / 3;
            else pricingSide = longerSide / 2;
        }
        
        // Round pricingSide to avoid gaps in range checks
        pricingSide = Math.round(pricingSide);
        
        let itemPower = 0;
        if (isArea) {
            itemPower = area * 100; // 100W per m2
        } else {
            itemPower = (pricingSide / 10) * 10; // 10W per 10cm
        }
        if (isBackLit) itemPower *= 0.6; // Back-lit uses less power (perimeter only)
        
        return { area, longerSide, pricingSide, isArea, isLongStrip, itemPower, w, h, selectedAddons: r.selectedAddons || [], itemProduct, isLuminous };
    });

    const luminousItems = tempItems.filter(i => i.isLuminous);
    if (luminousItems.length > 0) {
        totalEstimatedPower = luminousItems.reduce((sum, item) => sum + item.itemPower, 0);
        powerSupplyCount = Math.ceil(totalEstimatedPower / 320);
    }

    // 3. Calculate items
    const items: CalculatedItem[] = rects.map((r, idx) => {
        const { area, longerSide, pricingSide, isArea, isLongStrip, w, h, selectedAddons, itemProduct } = tempItems[idx];
        
        let unitPrice = 0;
        let itemBasePrice = 0;
        let itemAddonPrice = 0;
        let isOutOfRange = false;

        // Find bracket based on pricingSide (longer side adjusted for ratio)
        const bracket = itemProduct.brackets.find(b => 
            b.range === 'above' || (Array.isArray(b.range) && pricingSide >= b.range[0] && pricingSide <= b.range[1])
        );

        if (bracket) {
            let rawUnitPrice = r.type === 'english' ? bracket.priceEn : bracket.priceCn;
            
            if (isArea) {
                // Both sides >= 100cm -> Calculate by Area (m2)
                unitPrice = bracket.unit === 'm2' ? rawUnitPrice : rawUnitPrice * 100;
                itemBasePrice = unitPrice * area;
            } else {
                // One side >= 100cm, or both sides < 100cm -> Calculate by Length (cm)
                // If the matched bracket is defined in m2 (e.g., 100-120cm bracket), convert it to cm price
                unitPrice = bracket.unit === 'm2' ? rawUnitPrice / 100 : rawUnitPrice;
                itemBasePrice = unitPrice * pricingSide;
            }
        } else {
            isOutOfRange = true;
        }

        // Identify active addons for this item (item-specific + mandatory)
        const activeAddonNames = Array.from(new Set([
            ...selectedAddons,
            ...itemProduct.addons.filter(a => mandatoryAddonNames.includes(a.name)).map(a => a.name)
        ]));

        if (!isOutOfRange) {
            activeAddonNames.forEach(addonName => {
                const addon = itemProduct.addons.find(a => a.name === addonName);
                if (addon) {
                    // Skip mandatory multiplier/global addons here, they are handled globally
                    if (mandatoryAddonNames.includes(addonName)) return;

                    if (isArea) {
                        if (addon.unit === 'cm') itemAddonPrice += (addon.price * 100) * area;
                        else if (addon.unit === 'piece') itemAddonPrice += addon.price;
                        else if (addon.unit === 'm2') itemAddonPrice += addon.price * area;
                    } else {
                        if (addon.unit === 'cm') itemAddonPrice += addon.price * pricingSide;
                        else if (addon.unit === 'piece') itemAddonPrice += addon.price;
                        else if (addon.unit === 'm2') itemAddonPrice += addon.price * area;
                    }
                }
            });
        }

        let thumbnailUrl = "";
        if (rawImgObj) {
            try {
                // Draw the full image onto a canvas matching Konva's coordinate space
                const fullCanvas = document.createElement('canvas');
                fullCanvas.width = imageSize.width || 800;
                fullCanvas.height = imageSize.height || 600;
                const fullCtx = fullCanvas.getContext('2d');
                if (fullCtx) {
                    fullCtx.fillStyle = '#ffffff';
                    fullCtx.fillRect(0, 0, fullCanvas.width, fullCanvas.height);
                    fullCtx.drawImage(rawImgObj, 0, 0, fullCanvas.width, fullCanvas.height);

                    const canvas = document.createElement('canvas');
                    const MAX_DIM = 60;
                    const scale = Math.min(MAX_DIM / r.width, MAX_DIM / r.height);
                    canvas.width = Math.max(1, r.width * scale);
                    canvas.height = Math.max(1, r.height * scale);
                    const ctx = canvas.getContext('2d');
                    if (ctx) {
                        ctx.drawImage(fullCanvas, r.x, r.y, r.width, r.height, 0, 0, canvas.width, canvas.height);
                        thumbnailUrl = canvas.toDataURL('image/jpeg', 0.85);
                    }
                }
            } catch (e) {
                console.warn('Could not generate thumbnail', e);
            }
        }

        return { 
            name: r.char || '字', 
            type: r.type || 'chinese', 
            width: Math.round(w), 
            height: Math.round(h), 
            pricingLength: isArea ? 0 : pricingSide, 
            pricingArea: isArea ? area : 0, 
            formula: isArea ? `${(w/100).toFixed(2)}m*${(h/100).toFixed(2)}m=${area.toFixed(2)}m²` : (isLongStrip ? `${longerSide.toFixed(0)}cm(长条折算:${pricingSide.toFixed(0)}cm)` : `${longerSide.toFixed(0)}cm`),
            unitPrice,
            itemBasePrice,
            itemAddonPrice,
            selectedAddons,
            itemProduct,
            isOutOfRange,
            thumbnailUrl
        };
    });
    
    let totalBasePrice = 0;
    let totalItemAddonPrice = 0;
    let multiplier = 1;
    let globalAddonPrice = 0;

    items.forEach(item => {
        if (!item.isOutOfRange) {
            totalBasePrice += item.itemBasePrice;
            totalItemAddonPrice += item.itemAddonPrice;
        }
    });

    process.push(`基础材料费: ¥${Math.round(totalBasePrice)}`);

    // 4. Handle mandatory/global addons and summarize selected addons
    const addonCosts: Record<string, number> = {};
    items.forEach((item, idx) => {
        if (item.isOutOfRange) return;
        const itemProduct = tempItems[idx].itemProduct;

        const activeAddonNames = Array.from(new Set([
            ...item.selectedAddons,
            ...itemProduct.addons.filter(a => mandatoryAddonNames.includes(a.name)).map(a => a.name)
        ]));

        activeAddonNames.forEach(addonName => {
            const addon = itemProduct.addons.find(a => a.name === addonName);
            if (addon && !mandatoryAddonNames.includes(addonName)) {
                let cost = 0;
                if (item.pricingArea > 0) {
                    if (addon.unit === 'cm') cost = (addon.price * 100) * item.pricingArea;
                    else if (addon.unit === 'piece') cost = addon.price;
                    else if (addon.unit === 'm2') cost = addon.price * item.pricingArea;
                } else {
                    if (addon.unit === 'cm') cost = addon.price * item.pricingLength;
                    else if (addon.unit === 'piece') cost = addon.price;
                    else if (addon.unit === 'm2') cost = addon.price * (item.width * item.height / 10000);
                }
                addonCosts[addonName] = (addonCosts[addonName] || 0) + cost;
            }
        });
    });

    Object.entries(addonCosts).forEach(([name, cost]) => {
        if (cost > 0) {
            process.push(`${name}增费: ¥${Math.round(cost)}`);
        }
    });

    // Global addons
    const allActiveAddonNames = Array.from(new Set([
        ...items.flatMap(i => i.selectedAddons),
        ...tempItems.flatMap(i => i.itemProduct.addons.filter(a => mandatoryAddonNames.includes(a.name)).map(a => a.name))
    ]));

    const uniqueGlobalAddons = new Map<string, any>();
    tempItems.forEach(i => {
        i.itemProduct.addons.forEach(a => {
            if (!uniqueGlobalAddons.has(a.name)) uniqueGlobalAddons.set(a.name, a);
        });
    });

    uniqueGlobalAddons.forEach(addon => {
        if (!allActiveAddonNames.includes(addon.name)) return;

        if (addon.name === "加钢架带安字") {
            process.push(`加钢架带安字: 需后期人工计算费用`);
        } else if (addon.name === "电源") {
            const p = 35 * powerSupplyCount;
            globalAddonPrice += p;
            process.push(`电源费: ¥35 * ${powerSupplyCount}台 = ¥${p}`);
        } else if (addon.name === "钢架喷漆") {
            process.push(`钢架喷漆: 需后期人工计算费用`);
        }
    });

    const finalBasePrice = totalBasePrice * multiplier;
    const totalPrice = finalBasePrice + totalItemAddonPrice + globalAddonPrice;

    const hasOutOfRange = items.some(item => item.isOutOfRange);
    if (hasOutOfRange) {
        process.push("注意：包含超出尺寸项目，建议人工核价");
    }

    if (luminousItems.length > 0) {
        process.push(`发光字预计总功率 ${Math.round(totalEstimatedPower)}W，需 ${powerSupplyCount} 台电源`);
    }

    setResult({
      items,
      totalLength: items.reduce((sum, item) => sum + item.pricingLength, 0),
      totalArea: items.reduce((sum, item) => sum + item.pricingArea, 0),
      basePrice: Math.round(finalBasePrice),
      addonPrice: Math.round(totalItemAddonPrice + globalAddonPrice),
      totalPrice: Math.round(totalPrice),
      powerSupplyCount: luminousItems.length > 0 ? powerSupplyCount : undefined,
      calculationProcess: process
    });
  }, [rects, actualHeight, products, referenceId, rawImgObj]);

  // Auto-recalculate when state changes if we already have results
  useEffect(() => {
    if (result) {
      calculateWithRef();
    }
  }, [rects, actualHeight, referenceId]);

  const downloadCurrentTable = async () => {
    if (!currentTableRef.current || !result) return;
    setStatus('正在生成报价表图片...');
    try {
        const dataUrl = await htmlToImage.toJpeg(currentTableRef.current, {
            quality: 0.9,
            pixelRatio: 2,
            backgroundColor: '#ffffff'
        });
        const link = document.createElement('a');
        link.download = `当前报价表_${new Date().getTime()}.jpg`;
        link.href = dataUrl;
        link.click();
        showToast('报价表下载成功');
        setStatus('计算完成！');
    } catch(e) {
        console.error("生成报价表失败", e);
        showToast('生成图表失败');
        setStatus('计算完成！');
    }
  };

  const downloadHistoryQuote = async (quoteId: string) => {
    const el = document.getElementById(`history-card-${quoteId}`);
    if (!el) return;
    
    // Hide buttons for export
    const buttons = el.querySelectorAll('.export-hide');
    buttons.forEach(b => ((b as HTMLElement).style.opacity = '0'));
    
    try {
        showToast('正在生成长图，请稍候...');
        const dataUrl = await htmlToImage.toJpeg(el, {
            quality: 0.9,
            pixelRatio: 2,
            backgroundColor: '#ffffff'
        });
        const link = document.createElement('a');
        link.download = `报价单_${quoteId}.jpg`;
        link.href = dataUrl;
        link.click();
        showToast('长图下载成功');
    } catch(e) {
        console.error("历史报价生成失败", e);
        showToast('生成图表失败');
    } finally {
        buttons.forEach(b => ((b as HTMLElement).style.opacity = ''));
    }
  };

  const saveCurrentQuote = async () => {
    if (!result) return;
    
    setStatus('正在生成预览图以供保存...');
    let previewDataUrl: string | undefined;

    if (rawImgObj && rects.length > 0) {
        try {
            // Find bounding box for all rects
            let minX = Infinity;
            let minY = Infinity;
            let maxRight = -Infinity;
            let maxBottom = -Infinity;

            rects.forEach(r => {
                if (r.x < minX) minX = r.x;
                if (r.y < minY) minY = r.y;
                if (r.x + r.width > maxRight) maxRight = r.x + r.width;
                if (r.y + r.height > maxBottom) maxBottom = r.y + r.height;
            });

            // Add padding (20px)
            const padding = 20;
            minX = Math.max(0, minX - padding);
            minY = Math.max(0, minY - padding);
            maxRight = Math.min(imageSize.width || 800, maxRight + padding);
            maxBottom = Math.min(imageSize.height || 600, maxBottom + padding);

            const cw = maxRight - minX;
            const ch = maxBottom - minY;

            if (cw > 0 && ch > 0) {
                // Draw the full image using white background
                const fullCanvas = document.createElement('canvas');
                fullCanvas.width = imageSize.width || 800;
                fullCanvas.height = imageSize.height || 600;
                const fullCtx = fullCanvas.getContext('2d');
                if (fullCtx) {
                    fullCtx.fillStyle = '#ffffff';
                    fullCtx.fillRect(0, 0, fullCanvas.width, fullCanvas.height);
                    fullCtx.drawImage(rawImgObj, 0, 0, fullCanvas.width, fullCanvas.height);

                    // Crop into final preview
                    const cropCanvas = document.createElement('canvas');
                    cropCanvas.width = cw;
                    cropCanvas.height = ch;
                    const cropCtx = cropCanvas.getContext('2d');
                    if (cropCtx) {
                        cropCtx.drawImage(fullCanvas, minX, minY, cw, ch, 0, 0, cw, ch);
                        previewDataUrl = cropCanvas.toDataURL('image/jpeg', 0.85);
                    }
                }
            }
        } catch(e) {
            console.error("生成预览切图失败", e);
        }
    } else if (containerRef.current) {
        try {
            previewDataUrl = await htmlToImage.toJpeg(containerRef.current, {
                quality: 0.6,
                pixelRatio: 1,
                backgroundColor: '#ffffff'
            });
        } catch(e) {
            console.error("生成全屏预览图失败", e);
        }
    }
    
    const newQuote: SavedQuote = {
      id: new Date().getTime().toString(),
      timestamp: new Date().getTime(),
      name: `报价单 ${new Date().toLocaleString()}`,
      items: result.items,
      totalPrice: result.totalPrice,
      totalLength: result.totalLength,
      totalArea: result.totalArea,
      contentImage: previewDataUrl
    };
    
    const newHistory = [newQuote, ...savedQuotes];
    
    // Attempt saving with capacity reduction if quota exceeded
    while(newHistory.length > 0) {
      try {
        localStorage.setItem('viva_quotes_history', JSON.stringify(newHistory));
        break; // Success
      } catch (e: any) {
        if (e.name === 'QuotaExceededError' && newHistory.length > 1) {
            // Remove the oldest quote and try again
            newHistory.pop();
        } else {
            console.error('LocalStorage error', e);
            break;
        }
      }
    }
    
    setSavedQuotes(newHistory);
    setStatus('报价已成功保存');
    showToast('已保存当前报价及内容图至历史记录');
  };

  const [showRules, setShowRules] = useState(false);
  const [currentHelpText, setCurrentHelpText] = useState('');

  // Preload UI images in background
  useEffect(() => {
    const urlsToPreload: string[] = [
      '/scsl.webp',
      '/slgz.webp',
    ];
    
    // Add all manufacturer product images to preloader
    if (products) {
      products.forEach(p => {
        if (p.image) {
          urlsToPreload.push(p.image);
        }
      });
    }

    urlsToPreload.forEach(url => {
      const img = new Image();
      img.src = url;
    });
  }, [products]);

  // Rotate random help text every 15 seconds
  useEffect(() => {
    const helpTexts = [
      "按住 Shift 键框选可加选 / 减选文字：首次框选选中目标，再次框选同一区域即可移除选择。",
      "请将文件中的LOGO首先标记为中文，然后再在增费配置里面标记其为LOGO。",
      "点击画布左上角“+”可添加识别框，以便手动调整识别内容。",
      "输入文字实际高度的时候，必须而且只能选中其中一个元素。",
      "为确保报价准确，请务必将所有需要制作的内容正确标记。"
    ];
    
    // Set initial text
    setCurrentHelpText(helpTexts[Math.floor(Math.random() * helpTexts.length)]);

    // Start interval block
    const intervalId = setInterval(() => {
      setCurrentHelpText(prev => {
        const others = helpTexts.filter(t => t !== prev);
        const pool = others.length > 0 ? others : helpTexts;
        return pool[Math.floor(Math.random() * pool.length)];
      });
    }, 15000);

    return () => clearInterval(intervalId);
  }, []);

  return (
    <div className="bg-gray-50 h-full flex flex-col overflow-hidden">
      <style>{`
        @keyframes border-pulse {
          0% { border-color: rgba(59, 130, 246, 0.5); box-shadow: 0 0 0 0 rgba(59, 130, 246, 0.4); }
          70% { border-color: rgba(59, 130, 246, 1); box-shadow: 0 0 0 10px rgba(59, 130, 246, 0); }
          100% { border-color: rgba(59, 130, 246, 0.5); box-shadow: 0 0 0 0 rgba(59, 130, 246, 0); }
        }
        .canvas-selected {
          animation: border-pulse 2s infinite;
        }
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>

      {view === 'quote' && (
        <div className="flex-1 flex flex-col p-4 w-full h-full overflow-y-auto no-scrollbar">
          <div className="flex-none flex flex-col lg:flex-row overflow-hidden border border-gray-200 rounded-xl shadow-sm bg-white h-[950px] mb-6">
          {/* Left Panel: Controls */}
          <div className="w-full lg:w-[400px] xl:w-[450px] flex-none bg-white border-r border-gray-200 flex flex-col h-full overflow-y-auto no-scrollbar z-10">
            <div className="px-5 pb-5 pt-[11px] space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-black text-gray-800 flex items-center">
                  <span className="w-2 h-6 bg-blue-600 rounded-full mr-3"></span>
                  报价方案配置
                </h2>
                <div className="flex gap-0.5">
                  <button 
                    onClick={() => setShowHistoryModal(true)}
                    className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors flex items-center relative"
                    title="历史报价"
                  >
                    <History size={18} />
                    {savedQuotes.length > 0 && <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full border border-white"></span>}
                  </button>
                  <a 
                    href="https://my.feishu.cn/wiki/BrWgwYZHxiZsIhk1gggcl9j9n2x?from=from_copylink"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors flex items-center"
                    title="查看教程"
                  >
                    <BookOpen size={18} />
                  </a>
                  <button 
                    onClick={() => setShowRules(true)}
                    className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                    title="算量规则"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
                  </button>
                  <button 
                    onClick={() => setShowLegend(true)}
                    className="p-1.5 text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                    title="查看图例"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="9" y1="21" x2="9" y2="9"></line></svg>
                  </button>
                </div>
              </div>

              {/* Upload Section */}
              <div className="bg-gray-50 p-2 rounded-2xl border border-gray-200">
                <label className="flex flex-col items-center justify-center w-full h-[120px] border-2 border-blue-300 border-dashed rounded-xl cursor-pointer bg-white hover:bg-blue-50 transition-colors group">
                  <div className="flex flex-col items-center justify-center py-2">
                    <svg className="w-8 h-8 mb-2 text-blue-500 group-hover:scale-110 transition-transform" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" /></svg>
                    <p className="text-base text-gray-600 font-bold"><span className="text-blue-600">点击上传或拖拽</span> SVG格式文件</p>
                  </div>
                  <input type="file" accept=".svg" onChange={handleFileUpload} className="hidden" />
                </label>
                <div className="mt-1.5 text-center">
                  <button onClick={() => setShowRequirements(true)} className="text-xs text-blue-600 hover:text-blue-800 font-medium underline">查看SVG上传要求</button>
                </div>
              </div>

              {/* Marking Controls */}
              <div className="space-y-2">
                <div className="flex items-center justify-between mb-0.5">
                  <h3 className="text-sm font-bold text-gray-700 flex items-center">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2 text-slate-400"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
                    元素标记配置
                  </h3>
                  <button 
                    onClick={handleClearMarks}
                    className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors group"
                    title="清除所有标记并还原状态"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="group-hover:rotate-12 transition-transform"><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
                  </button>
                </div>

                <div className="space-y-3">
                  {/* Step A: Type */}
                  <div className="group bg-gray-50/50 p-2 rounded-2xl border border-gray-100 hover:border-blue-200 hover:bg-blue-50/30 transition-all">
                    <div className="flex gap-2 items-center">
                      <div className="w-9 h-9 rounded-xl bg-white text-blue-500 flex items-center justify-center shrink-0 shadow-sm border border-gray-100 group-hover:border-blue-100 group-hover:text-blue-600 transition-colors">
                        <Type size={18} strokeWidth={2.5} />
                      </div>
                      <div className="flex-1 flex -space-x-px">
                        <select 
                          className="flex-1 min-w-0 p-2 border border-gray-200 rounded-l-xl text-sm outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 bg-white z-10 transition-all" 
                          value={markType} 
                          onChange={e => setMarkType(e.target.value)}
                        >
                          <option value="chinese">中文</option>
                          <option value="english">英文</option>
                        </select>
                        <button 
                          onClick={handleMarkType} 
                          className="px-3 py-2 bg-blue-400 hover:bg-blue-500 text-white text-xs font-bold rounded-r-xl transition-all active:scale-[0.98] whitespace-nowrap shadow-sm flex items-center gap-1"
                        >
                          标记类型
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Step B: Product */}
                  <div className="group bg-gray-50/50 p-2 rounded-2xl border border-gray-100 hover:border-blue-200 hover:bg-blue-50/30 transition-all">
                    <div className="flex gap-2 items-center">
                      <div className="w-9 h-9 rounded-xl bg-white text-blue-500 flex items-center justify-center shrink-0 shadow-sm border border-gray-100 group-hover:border-blue-100 group-hover:text-blue-600 transition-colors">
                        <Package size={18} strokeWidth={2.5} />
                      </div>
                      <div className="flex-1 flex -space-x-px">
                        <select 
                          className="flex-1 min-w-0 p-2 border border-gray-200 rounded-l-xl text-sm outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 bg-white z-10 transition-all" 
                          value={markProduct} 
                          onChange={e => setMarkProduct(e.target.value)}
                        >
                          {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                        <button 
                          onClick={handleMarkProduct} 
                          className="px-3 py-2 bg-blue-400 hover:bg-blue-500 text-white text-xs font-bold rounded-r-xl transition-all active:scale-[0.98] whitespace-nowrap shadow-sm flex items-center gap-1"
                        >
                          标记类别
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Step C: Addon */}
                  <div className="group bg-gray-50/50 p-2 rounded-2xl border border-gray-100 hover:border-blue-200 hover:bg-blue-50/30 transition-all">
                    <div className="flex gap-2 items-center">
                      <div className="w-9 h-9 rounded-xl bg-white text-blue-500 flex items-center justify-center shrink-0 shadow-sm border border-gray-100 group-hover:border-blue-100 group-hover:text-blue-600 transition-colors">
                        <PlusCircle size={18} strokeWidth={2.5} />
                      </div>
                      <div className="flex-1 flex -space-x-px">
                        <select 
                          className="flex-1 min-w-0 p-2 border border-gray-200 rounded-l-xl text-sm outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 bg-white z-10 transition-all" 
                          value={markAddon} 
                          onChange={e => setMarkAddon(e.target.value)}
                        >
                          <option value="">请选择增费项目</option>
                          {availableAddons.map(a => <option key={a} value={a}>{a}</option>)}
                        </select>
                        <button 
                          onClick={handleMarkAddon} 
                          className="px-3 py-2 bg-blue-400 hover:bg-blue-500 text-white text-xs font-bold rounded-r-xl transition-all active:scale-[0.98] whitespace-nowrap shadow-sm flex items-center gap-1"
                        >
                          标记增费
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Default Config Display */}
                {products.find(p => p.id === markProduct)?.defaultConfig && (
                  <div className="bg-blue-50 p-3 rounded-xl border border-blue-100 shadow-inner mt-2">
                    <h5 className="text-sm font-bold text-blue-800 mb-1 flex items-center">
                      <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-1.5"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
                      当前产品默认配置
                    </h5>
                    <div className="text-xs font-medium text-blue-600 space-y-0.5">
                      {products.find(p => p.id === markProduct)?.defaultConfig.map((config, idx) => (
                        <div key={idx} className="flex items-start">
                          <span className="mr-1.5 mt-0.5 text-blue-400">•</span>
                          <span>{config}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Steps */}
              <div className="space-y-1 pt-2 border-t border-gray-100">
                {/* Step 1 */}
                <div className="flex items-center p-2 h-[60px] bg-white rounded-xl shadow-sm hover:bg-blue-50 transition-all border border-gray-200 hover:border-blue-300 group">
                  <div className="w-8 h-8 rounded-lg bg-blue-400 text-white flex items-center justify-center font-black text-sm group-hover:scale-110 transition-transform shrink-0">1</div>
                  <div className="ml-3 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-black text-gray-800">单个蓝色框文字实际高度</span>
                      <div className="relative w-28">
                        <input 
                            type="number" 
                            placeholder="如: 50" 
                            className="w-full p-1.5 pr-8 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm font-bold bg-white" 
                            value={actualHeight || ''}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setActualHeight(val);
                              if (val > 0) setStatus('请点击计算报价');
                            }} 
                        />
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-sm font-bold text-gray-400">cm</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Step 2 */}
                <div className="flex flex-col gap-1">
                  {calcError && (
                    <div className="text-sm text-red-500 px-1 animate-pulse">
                      请选择具体的一个字让其变为蓝色框，请勿多选
                    </div>
                  )}
                  <button 
                    onClick={handleCalculateClick} 
                    className="w-full flex items-center p-2 h-[60px] bg-white rounded-xl shadow-sm hover:bg-blue-50 transition-all border border-gray-200 hover:border-blue-300 group"
                  >
                    <div className="w-8 h-8 rounded-lg bg-blue-400 text-white flex items-center justify-center font-black text-sm group-hover:scale-110 transition-transform shrink-0">2</div>
                    <div className="ml-3 text-left">
                      <div className="text-sm font-black text-gray-800">点击计算报价</div>
                    </div>
                  </button>
                </div>

                {/* Step 3 */}
                <button 
                  onClick={saveCurrentQuote} 
                  className="w-full flex items-center p-2 h-[60px] bg-white rounded-xl shadow-sm hover:bg-blue-50 transition-all border border-gray-200 hover:border-blue-300 group disabled:opacity-50 disabled:cursor-not-allowed"
                  disabled={!result}
                >
                  <div className="w-8 h-8 rounded-lg bg-blue-400 text-white flex items-center justify-center font-black text-sm group-hover:scale-110 transition-transform shrink-0">3</div>
                  <div className="ml-3 text-left">
                    <div className="text-sm font-black text-gray-800">保存当前报价</div>
                  </div>
                </button>
              </div>
            </div>
          </div>

          {/* Right Panel: Canvas & Results */}
          <div className="flex-1 flex flex-col bg-gray-50 overflow-hidden relative">
            <div className="flex-1 flex flex-col p-0">
              {image ? (
                <div className="flex-1 flex flex-col bg-transparent overflow-hidden relative">
                  <div 
                    ref={containerRef} 
                    className={`flex-1 w-full relative outline-none transition-colors bg-transparent ${isCanvasSelected ? 'ring-2 ring-blue-500 ring-inset' : ''}`}
                    tabIndex={0}
                    onClick={(e) => {
                      if (e.target === containerRef.current) {
                        setIsCanvasSelected(false);
                        setSelectedIds([]);
                      }
                    }}
                  >
                    {/* Top Controls Overlay */}
                    <div className="absolute top-[7px] left-4 right-4 z-30 flex items-center justify-between pointer-events-none">
                      <div className="flex items-center gap-3 pointer-events-auto">
                        {/* Manual Add Box Button */}
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            addRect();
                          }}
                          className="w-10 h-10 bg-white/90 backdrop-blur shadow-lg rounded-xl border border-gray-200 flex items-center justify-center text-blue-600 hover:bg-blue-50 hover:scale-110 transition-all active:scale-95 group"
                          title="手动添加测量框"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                        </button>

                        {status && (
                          <div className="bg-white/90 backdrop-blur px-4 py-2 rounded-xl shadow-lg border border-gray-200 text-sm font-bold text-blue-600 animate-in fade-in slide-in-from-left-4">
                            {status}
                          </div>
                        )}
                      </div>

                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          clearImage();
                        }}
                        className="w-10 h-10 bg-white/90 backdrop-blur shadow-lg rounded-xl border border-gray-200 flex items-center justify-center text-red-600 hover:bg-red-50 hover:scale-110 transition-all active:scale-95 pointer-events-auto"
                        title="删除当前SVG文件"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                      </button>
                    </div>

                    <Stage 
                      width={containerSize.width || 800} 
                      height={containerSize.height || 600} 
                      scaleX={zoom}
                      scaleY={zoom}
                      x={stagePos.x}
                      y={stagePos.y}
                      onWheel={handleWheel}
                      onMouseDown={handleMouseDown}
                      onMouseMove={handleMouseMove}
                      onMouseUp={handleMouseUp}
                      onMouseLeave={() => setIsPanning(false)}
                      className={isPanning ? 'cursor-grabbing' : (selectionBox.visible ? 'cursor-crosshair' : 'cursor-default')}
                    >
                        <Layer>
                            <KonvaImage image={imgElement} width={imageSize.width} height={imageSize.height} listening={false} />
                            {rects.map(r => (
                                <DraggableRect 
                                    key={r.id} 
                                    shapeProps={{...r, isLocked: r.id === referenceId}} 
                                    isSelected={selectedIds.includes(r.id)} 
                                    onSelect={(e: any) => {
                                      if (e && e.evt && e.evt.shiftKey) {
                                        if (selectedIds.includes(r.id)) {
                                          setSelectedIds(selectedIds.filter(id => id !== r.id));
                                        } else {
                                          setSelectedIds([...selectedIds, r.id]);
                                        }
                                      } else {
                                        setSelectedIds([r.id]);
                                      }
                                    }} 
                                    onChange={(newAttrs: any) => setRects(rects.map(rect => rect.id === newAttrs.id ? newAttrs : rect))} 
                                    onDelete={() => {
                                        setRects(prev => prev.filter(rect => rect.id !== r.id));
                                        if (selectedIds.includes(r.id)) setSelectedIds(selectedIds.filter(id => id !== r.id));
                                    }}
                                />
                            ))}
                            {selectionBox.visible && (
                              <Rect
                                x={selectionBox.x}
                                y={selectionBox.y}
                                width={selectionBox.width}
                                height={selectionBox.height}
                                fill="rgba(0, 161, 255, 0.3)"
                                stroke="#00A1FF"
                                strokeWidth={1 / zoom}
                              />
                            )}
                        </Layer>
                    </Stage>
                  </div>
                  
                  <div className="flex-none p-3 bg-white border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                      <div className="flex items-center gap-4 overflow-hidden">
                        {/* Zoom Controls */}
                        <div className="flex items-center space-x-2 shrink-0">
                          <button onClick={() => handleZoomSlider(Math.max(0.1, zoom - 0.1))} className="p-1.5 hover:bg-gray-100 rounded-md text-gray-600 transition-all" title="缩小">
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>
                          </button>
                          <input 
                            type="range" 
                            min="0.1" 
                            max="3" 
                            step="0.1" 
                            value={zoom} 
                            onChange={(e) => handleZoomSlider(parseFloat(e.target.value))}
                            className="w-24 h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                          />
                          <button onClick={() => handleZoomSlider(Math.min(3, zoom + 0.1))} className="p-1.5 hover:bg-gray-100 rounded-md text-gray-600 transition-all" title="放大">
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="11" y1="8" x2="11" y2="14"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>
                          </button>
                          <span className="text-xs font-bold text-gray-600 w-10 text-center">{Math.round(zoom * 100)}%</span>
                          <div className="w-px h-4 bg-gray-300 mx-1"></div>
                          <button onClick={centerImage} className="text-sm font-bold text-blue-600 hover:text-blue-800 px-2 py-1 hover:bg-blue-50 rounded transition-colors whitespace-nowrap">复位</button>
                        </div>
                        {/* Help Text */}
                        <div className="hidden lg:flex items-center text-xs text-amber-600 bg-amber-50 px-3 py-1.5 rounded-full font-medium truncate shrink">
                          <svg className="w-3.5 h-3.5 mr-1.5 shrink-0" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
                          <span className="truncate">{currentHelpText}</span>
                        </div>
                      </div>

                      {/* Hint Text */}
                      <div className="text-sm text-gray-500 font-bold flex items-center gap-4">
                        <div className="flex items-center gap-3">
                          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-red-500"></span>中文</span>
                          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>英文</span>
                        </div>
                      </div>
                    </div>
                </div>
              ) : (
                <div className="flex-1 flex items-center justify-center bg-white rounded-2xl border-2 border-dashed border-gray-300 text-gray-400">
                  <div className="text-center">
                    <svg className="mx-auto h-12 w-12 text-gray-300 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                      <path vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 13h6m-3-3v6m-9 1V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
                    </svg>
                    <h3 className="mt-2 text-sm font-semibold text-gray-900">暂无图片</h3>
                    <p className="mt-1 text-sm text-gray-500">请在左侧上传 SVG 文件开始标注</p>
                  </div>
                </div>
              )}

              {/* Results Table removed from here */}
            </div>
          </div>
        </div>

        {result && (
          <div className="p-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-gray-800">当前报价明细</h3>
              <button 
                onClick={downloadCurrentTable}
                className="px-4 py-2 bg-blue-50 text-blue-600 hover:bg-blue-100 font-bold rounded-lg transition-colors flex items-center text-sm shadow-sm border border-blue-200"
              >
                <Download className="w-4 h-4 mr-2" /> 下载当前报价单
              </button>
            </div>
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden" ref={currentTableRef}>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left border-collapse text-gray-700">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-3 py-2 font-bold text-gray-900 w-[72px] text-center">序号</th>
                      <th className="px-3 py-2 font-bold text-gray-900">报价对象</th>
                      <th className="px-3 py-2 font-bold text-gray-900 w-[140px]">元素类型</th>
                      <th className="px-3 py-2 font-bold text-gray-900">产品类别</th>
                      <th className="px-3 py-2 font-bold text-gray-900">实际尺寸(cm)</th>
                      <th className="px-3 py-2 font-bold text-gray-900">计价数值</th>
                      <th className="px-3 py-2 font-bold text-gray-900">单价</th>
                      <th className="px-3 py-2 font-bold text-gray-900 min-w-[200px]">增费项目</th>
                      <th className="px-3 py-2 font-bold text-gray-900">金额</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {result.items.slice(0, isExpanded ? result.items.length : 12).map((item, i) => (
                      <tr key={i} className="hover:bg-blue-50/50 transition-colors">
                        <td className="px-3 py-1.5 text-sm text-gray-500 text-center">{i + 1}</td>
                        <td className="px-3 py-1.5 align-middle">
                          <div className="flex items-center justify-center">
                            {item.thumbnailUrl ? (
                              <div className="w-10 h-10 bg-white border border-gray-200 rounded overflow-hidden flex items-center justify-center shrink-0">
                                <img src={item.thumbnailUrl} alt="预览" className="max-w-full max-h-full object-contain" />
                              </div>
                            ) : (
                              <span className="text-gray-400 text-xs truncate max-w-[60px]" title={item.name}>{item.name.replace(/^path_|^g_/, '')}</span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-1.5">
                          <select
                            className="w-full p-1 border border-gray-300 rounded-lg bg-white text-xs font-medium outline-none focus:ring-2 focus:ring-blue-500"
                            value={item.type}
                            onChange={(e) => {
                              const newType = e.target.value;
                              const newRects = rects.map((r, idx) => {
                                if (idx === i) {
                                  let newAddons = [...r.selectedAddons];
                                  if (newType === 'logo') {
                                    if (!newAddons.includes('实心复杂LOGO') && item.itemProduct.addons.some(a => a.name === '实心复杂LOGO')) {
                                      newAddons.push('实心复杂LOGO');
                                    }
                                  } else if (r.type === 'logo' && newType !== 'logo') {
                                    newAddons = newAddons.filter(a => a !== '实心复杂LOGO');
                                  }
                                  return { ...r, type: newType, selectedAddons: newAddons };
                                }
                                return r;
                              });
                              setRects(newRects);
                            }}
                          >
                            <option value="chinese">中文</option>
                            <option value="english">英文</option>
                            <option value="logo">标志LOGO</option>
                            <option value="other">其他</option>
                          </select>
                        </td>
                        <td className="px-3 py-1.5">
                          <select
                            className="w-full p-1 border border-gray-300 rounded-lg bg-white text-xs font-medium outline-none focus:ring-2 focus:ring-blue-500"
                            value={item.itemProduct.id}
                            onChange={(e) => {
                              const newProductId = e.target.value;
                              const newRects = rects.map((r, idx) => {
                                if (idx === i) {
                                  return { ...r, productId: newProductId };
                                }
                                return r;
                              });
                              setRects(newRects);
                            }}
                          >
                            {products.map(p => (
                              <option key={p.id} value={p.id}>{p.name}</option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-1.5 text-sm text-gray-700">{item.width} x {item.height}</td>
                        <td className="px-3 py-1.5 text-sm text-gray-700">{item.formula}</td>
                        <td className="px-3 py-1.5 text-sm text-gray-700 font-medium">
                          {item.isOutOfRange ? '-' : `¥${item.unitPrice}`}
                        </td>
                        <td className="px-3 py-1.5">
                          <div className="flex flex-wrap gap-1">
                            {!item.isOutOfRange && item.selectedAddons.map(addonName => {
                              const addon = item.itemProduct.addons.find(a => a.name === addonName);
                              return (
                                <span key={addonName} className="inline-flex items-center px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-xs font-bold">
                                  {addonName} {addon ? `(¥${addon.price}/${addon.unit === 'cm' ? 'cm' : addon.unit === 'm2' ? 'm²' : '个'})` : ''}
                                  <button 
                                    onClick={() => {
                                      const newRects = rects.map((r, idx) => {
                                        if (idx === i) {
                                          return { ...r, selectedAddons: r.selectedAddons.filter((a: string) => a !== addonName) };
                                        }
                                        return r;
                                      });
                                      setRects(newRects);
                                    }}
                                    className="ml-1 text-blue-600 hover:text-blue-900"
                                  >
                                    &times;
                                  </button>
                                </span>
                              );
                            })}
                            {!item.isOutOfRange && (
                              <select 
                                className="text-xs border border-gray-300 rounded bg-white px-1 py-0.5 outline-none focus:ring-1 focus:ring-blue-500"
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (!val) return;
                                  const newRects = rects.map((r, idx) => {
                                    if (idx === i) {
                                      const current = r.selectedAddons || [];
                                      if (!current.includes(val)) {
                                        return { ...r, selectedAddons: [...current, val] };
                                      }
                                    }
                                    return r;
                                  });
                                  setRects(newRects);
                                  e.target.value = '';
                                }}
                              >
                                <option value="">+ 增费</option>
                                {item.itemProduct.addons.filter(a => !item.selectedAddons.includes(a.name)).map(a => (
                                  <option key={a.name} value={a.name}>{a.name}</option>
                                ))}
                              </select>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2 font-bold text-red-600">
                          {item.isOutOfRange ? <span className="text-red-500 text-xs">超出尺寸</span> : `¥${Math.round(item.itemBasePrice + item.itemAddonPrice)}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {result.items.length > 12 && (
                <div className="border-t border-gray-100 bg-gray-50/50">
                  <button 
                    onClick={() => setIsExpanded(!isExpanded)}
                    className="w-full py-3 flex items-center justify-center text-gray-400 hover:text-blue-500 hover:bg-blue-50 transition-all group"
                  >
                    <div className={`transform transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`}>
                      <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
                    </div>
                    <span className="ml-2 text-xs font-bold tracking-widest uppercase">
                      {isExpanded ? '收起部分报价' : `展开剩余 ${result.items.length - 12} 项报价`}
                    </span>
                  </button>
                </div>
              )}

              <div className="bg-gray-50 p-6 border-t border-gray-200">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-stretch">
                  <div className="flex flex-col">
                    <h4 className="font-bold text-gray-800 mb-3 flex items-center">
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2 text-blue-600"><polyline points="4 7 4 4 20 4 20 7"></polyline><line x1="9" y1="20" x2="15" y2="20"></line><line x1="12" y1="4" x2="12" y2="20"></line></svg>
                      计算过程
                    </h4>
                    <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-lg relative overflow-hidden flex-1 flex flex-col justify-center">
                      <div className="absolute top-0 right-0 w-32 h-32 bg-blue-50 rounded-bl-full -z-10"></div>
                      <div className="text-sm font-medium text-gray-600 space-y-2 font-mono overflow-y-auto max-h-[160px] custom-scrollbar">
                        {result.calculationProcess.map((step, i) => (
                          <div key={i} className={step.includes('注意') ? 'text-red-500 font-bold' : ''}>{step}</div>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col">
                    <h4 className="font-bold text-gray-800 mb-3 flex items-center">
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2 text-red-600"><line x1="12" y1="1" x2="12" y2="23"></line><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg>
                      总计预估报价
                    </h4>
                    <div className="bg-white p-6 rounded-2xl border border-red-100 shadow-lg relative overflow-hidden flex-1 flex flex-col justify-center">
                      <div className="absolute top-0 right-0 w-32 h-32 bg-red-50 rounded-bl-full -z-10"></div>
                      <div className="flex items-baseline gap-2 mb-2 font-mono">
                        <span className="text-2xl font-bold text-red-600">¥</span>
                        <span className="text-5xl font-black text-red-600 tracking-tight">{result.totalPrice}</span>
                      </div>
                      <div className="text-sm font-medium text-gray-500 flex justify-between border-t border-gray-100 pt-3 mt-3 font-mono">
                        <span>基础材料: ¥{result.basePrice}</span>
                        <span>增费项目: ¥{result.addonPrice}</span>
                      </div>
                      <div className="mt-3 flex items-center justify-start text-sm font-medium text-gray-500 font-mono">
                        主城满1000元免费送货
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex flex-col">
                    <h4 className="font-bold text-gray-800 mb-3 flex items-center">
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2 text-gray-600"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>
                      服务商信息
                    </h4>
                    <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-lg relative overflow-hidden flex-1 flex flex-col justify-center">
                      <div className="absolute top-0 right-0 w-32 h-32 bg-gray-50 rounded-bl-full -z-10"></div>
                      
                      <div className="flex items-center gap-4">
                        <div className="flex flex-col flex-1 min-w-0">
                          {/* Logo and Name */}
                          <div className="flex items-center space-x-3 mb-3">
                            {currentManufacturer?.logo ? (
                              <img src={currentManufacturer.logo} alt="logo" className="h-10 object-contain shrink-0" />
                            ) : (
                              <div className="w-10 h-10 bg-red-700 rounded-xl flex items-center justify-center text-white font-bold text-lg shadow-lg shrink-0">
                                {currentManufacturer?.name?.substring(0, 2) || '诚意'}
                              </div>
                            )}
                            <div className="min-w-0">
                              <h3 className="text-base font-bold text-gray-900 truncate">{currentManufacturer?.name || '重庆诚意广告有限公司'}</h3>
                              <p className="text-xs text-black uppercase tracking-wider truncate">Precision Signage Factory</p>
                            </div>
                          </div>
                          
                          {/* Contact Info (Address, etc) */}
                          <div className="flex flex-col space-y-1.5 text-sm text-gray-600">
                            {currentManufacturer?.address && (
                              <div className="flex items-start space-x-2">
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-red-600 mt-0.5 shrink-0"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
                                <span className="line-clamp-2" title={currentManufacturer.address}>{currentManufacturer.address}</span>
                              </div>
                            )}
                            {currentManufacturer?.phone && (
                              <div className="flex items-center space-x-2">
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-red-600 shrink-0"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
                                <span>{currentManufacturer.phone}</span>
                              </div>
                            )}
                            {currentManufacturer?.qq && (
                              <div className="flex items-center space-x-2">
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-red-600 shrink-0"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>
                                <span>{currentManufacturer.qq}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* QR Codes */}
                        <div className="flex flex-col gap-2 shrink-0">
                          {(currentManufacturer?.qrcodes || []).map((qr, idx) => (
                            <div key={idx} className="flex flex-col items-center">
                              <div className="bg-white p-1.5 border border-gray-100 rounded-lg shadow-sm">
                                <img 
                                  src={qr.url} 
                                  alt={qr.label} 
                                  className="w-20 h-20 rounded object-contain"
                                  referrerPolicy="no-referrer"
                                />
                              </div>
                              <p className="mt-1 text-[11px] text-gray-400 uppercase tracking-wider text-center">{qr.label}</p>
                            </div>
                          ))}
                          {(!currentManufacturer?.qrcodes || currentManufacturer.qrcodes.length === 0) && (
                            <div className="flex flex-col items-center">
                              <div className="bg-white p-1.5 border border-gray-100 rounded-lg shadow-sm">
                                <img 
                                  src="https://api.apifox.com/api/v1/projects/7991410/resources/639245/image-preview" 
                                  alt="微信客服" 
                                  className="w-20 h-20 rounded"
                                  referrerPolicy="no-referrer"
                                />
                              </div>
                              <p className="mt-1 text-[11px] text-gray-400 uppercase tracking-wider text-center">联系微信客服</p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    )}

      {view === 'ai' && (
        <div className="flex-1 flex flex-col p-4 w-full h-full overflow-y-auto no-scrollbar">
          <div className="flex-none flex flex-col lg:flex-row overflow-hidden border border-gray-200 rounded-xl shadow-sm bg-white min-h-[950px]">
          {/* AI Left Panel */}
          <div className="w-full lg:w-[400px] xl:w-[450px] flex-none bg-white border-r border-gray-200 flex flex-col h-full overflow-y-auto no-scrollbar z-10">
            <div className="px-5 pb-5 pt-[11px] space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <h2 className="text-xl font-black text-gray-800 flex items-center">
                    <span className="w-2 h-6 bg-blue-600 rounded-full mr-3"></span>
                    AI效果图生成
                  </h2>
                  <button 
                    onClick={() => setShowApiKeyModal(true)} 
                    className={`ml-3 p-1.5 rounded-lg transition-all ${
                      !customApiKey.trim() 
                        ? 'bg-red-50 text-red-500 animate-[pulse_1.5s_infinite] shadow-[0_0_10px_rgba(239,68,68,0.3)]' 
                        : 'text-gray-400 hover:text-blue-600 hover:bg-blue-50'
                    }`} 
                    title="API设置"
                  >
                    <Settings size={20} />
                  </button>
                </div>
              </div>

              {/* Prompt Input */}
              <div className="space-y-2">
                <label className="text-sm font-bold text-gray-700 block">
                  1. 描述你想要的效果图
                  <span className="text-xs font-normal text-gray-500 ml-2">(输入 @ 引用产品)</span>
                </label>
                <div className="relative">
                  <textarea
                    ref={promptRef}
                    value={imagePrompt}
                    onChange={handlePromptChange}
                    onKeyDown={handlePromptKeyDown}
                    placeholder="例如：将“如家”两个中文字做成@不锈钢字 的效果安装在现代简约风格的公司形象墙上，夜晚，暖色调灯光，高级感..."
                    style={{ fontSize: '13px' }}
                    className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all min-h-[180px] resize-none overflow-hidden"
                  />
                  
                  {/* Mentions Dropdown */}
                  {showMentions && (
                    <div 
                      ref={mentionRef}
                      className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-xl shadow-2xl max-h-60 overflow-y-auto"
                      style={{ top: '100%' }}
                    >
                      {products.filter(p => p.name.toLowerCase().includes(mentionQuery.toLowerCase())).length > 0 ? (
                        products.filter(p => p.name.toLowerCase().includes(mentionQuery.toLowerCase())).map((product, index) => (
                          <button
                            key={product.id}
                            onClick={() => insertMention(product.name)}
                            className={`w-full text-left px-4 py-3 text-sm flex items-center gap-3 transition-colors ${index === mentionSelectedIndex ? 'bg-blue-50 text-blue-700' : 'hover:bg-gray-50 text-gray-700'}`}
                          >
                            <span className="font-medium">{product.name}</span>
                          </button>
                        ))
                      ) : (
                        <div className="px-4 py-3 text-sm text-gray-500 text-center">未找到匹配的产品</div>
                      )}
                    </div>
                  )}
                </div>
                
                <div className="flex gap-2">
                  <button 
                    onClick={optimizePrompt}
                    disabled={isOptimizingPrompt || !imagePrompt.trim()}
                    className="flex-1 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 text-sm font-bold rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {isOptimizingPrompt ? (
                      <><svg className="animate-spin h-4 w-4 text-blue-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg> 优化中...</>
                    ) : (
                      <><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"></path><path d="M5 3v4"></path><path d="M19 17v4"></path><path d="M3 5h4"></path><path d="M17 19h4"></path></svg> AI 优化提示词</>
                    )}
                  </button>
                </div>
              </div>

              {/* Reference Images */}
              <div className="space-y-3">
                <label className="text-sm font-bold text-gray-700 flex items-center justify-between">
                  <span>2. 参考图 (可选，最多3张)</span>
                  <span className="text-xs font-normal text-gray-500">{referenceImages.length}/3</span>
                </label>
                
                <div className="grid grid-cols-3 gap-3">
                  {referenceImages.map((img, idx) => (
                    <div key={idx} className="relative aspect-square rounded-xl overflow-hidden border border-gray-200 group">
                      <img 
                        src={img.url} 
                        alt={`Reference ${idx + 1}`} 
                        className="w-full h-full object-cover cursor-pointer hover:scale-110 transition-transform duration-300"
                        onClick={() => setPreviewImageUrl(img.url)}
                        title="点击放大查看"
                      />
                      <button 
                        onClick={(e) => { e.stopPropagation(); removeReferenceImage(idx); }}
                        className="absolute top-1 right-1 p-1 bg-black/50 text-white rounded-full hover:bg-red-600 transition-colors z-10"
                        title="删除图片"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                      </button>
                      <div className="absolute bottom-0 left-0 right-0 bg-black/60 text-white text-[11px] px-2 py-1 truncate text-center">
                        图{idx + 1}{img.productName ? ` - ${img.productName}` : ''}
                      </div>
                    </div>
                  ))}
                  
                  {referenceImages.length < 3 && (
                    <label className="aspect-square rounded-xl border-2 border-dashed border-gray-300 flex flex-col items-center justify-center cursor-pointer hover:border-blue-500 hover:bg-blue-50 transition-colors">
                      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-gray-400 mb-1"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"></rect><circle cx="9" cy="9" r="2"></circle><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"></path></svg>
                      <span className="text-xs text-gray-500 font-medium">上传参考图</span>
                      <input type="file" accept="image/*" onChange={handleReferenceImageUpload} className="hidden" />
                    </label>
                  )}
                </div>
              </div>

              {/* Generation Settings */}
              <div className="space-y-4 pt-4 border-t border-gray-100">
                <div className="space-y-2">
                  <label className="text-sm font-bold text-gray-700 block">模型选择</label>
                  <select 
                    value={selectedImageModel} 
                    onChange={e => setSelectedImageModel(e.target.value as any)}
                    className="w-full p-2.5 border border-gray-300 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                  >
                    <option value="gemini-3.1-flash-image-preview">NanaBanana2</option>
                    <option value="gemini-3-pro-image-preview">NanaBanana Pro</option>
                    <option value="doubao-seedream-5-0-260128">Seedream 5.0</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-gray-700 block">图片比例</label>
                    <select 
                      value={aspectRatio} 
                      onChange={e => setAspectRatio(e.target.value)}
                      className="w-full p-2.5 border border-gray-300 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                    >
                      {allAspectRatios.map(r => (
                        <option key={r.value} value={r.value}>{r.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-gray-700 block">画质</label>
                    <select 
                      value={imageQuality} 
                      onChange={e => setImageQuality(e.target.value as any)}
                      className="w-full p-2.5 border border-gray-300 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                    >
                      {selectedImageModel === 'doubao-seedream-5-0-260128' ? (
                        <>
                          <option value="2K">2K</option>
                          <option value="3K">3K</option>
                        </>
                      ) : (
                        <>
                          <option value="1K">1K</option>
                          <option value="2K">2K</option>
                          <option value="4K">4K</option>
                        </>
                      )}
                    </select>
                  </div>
                </div>
              </div>
            </div>
            
            <div className="p-6 border-t border-gray-100 bg-white flex-none">
              <button 
                onClick={isGeneratingImage ? stopGeneration : generateImage}
                disabled={!isGeneratingImage && !imagePrompt.trim()}
                className={`w-full py-4 text-white font-black rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 text-lg ${isGeneratingImage ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'}`}
              >
                {isGeneratingImage ? (
                  <><svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg> 停止生成</>
                ) : (
                  <><ImageIcon className="w-5 h-5" /> 生成效果图</>
                )}
              </button>
              <div className="mt-4 text-xs font-medium text-gray-500 text-left leading-relaxed px-1 bg-blue-50/50 p-3 rounded-xl border border-blue-100/50">
                温馨提示：<br/>
                1、使用前请输入厂家提供的API Key；<br/>
                2、本应用搭载业内最顶尖 AI 生图大模型，遥遥领先；<br/>
                3、本应用生成资产仅储存于用户浏览器中，请及时下载保存。
              </div>
            </div>
          </div>

          {/* AI Right Panel: Result & History */}
          <div className="flex-1 flex flex-row bg-gray-100 overflow-hidden">
            {/* AI Canvas Area */}
            <div className="flex-[3] p-6 flex flex-col items-center justify-center border-r border-gray-200">
              <div className="w-full h-full border-2 border-dashed border-gray-300 rounded-3xl flex flex-col items-center justify-center p-4 relative">
                {isGeneratingImage ? (
                  <div className="flex flex-col items-center animate-pulse">
                    <ImageIcon className="w-16 h-16 text-blue-500 mb-4 animate-bounce" />
                    <p className="text-xl font-bold text-blue-600">正在绘制效果图...</p>
                  </div>
                ) : generationError ? (
                  <div className="flex flex-col items-center p-8 text-center">
                    <div className="w-20 h-20 bg-red-50 rounded-full flex items-center justify-center mb-6 border border-red-100 shadow-sm">
                      <AlertCircle className="w-10 h-10 text-red-500" />
                    </div>
                    <h3 className="text-xl font-bold text-gray-800 mb-3">生成失败</h3>
                    <div className="bg-red-50 border border-red-100 p-4 rounded-xl max-w-md">
                      <p className="text-sm text-red-700 leading-relaxed font-medium">{generationError}</p>
                    </div>
                    <button 
                      onClick={generateImage}
                      className="mt-8 px-6 py-2.5 bg-gray-800 text-white font-bold rounded-lg hover:bg-black transition-all shadow-md flex items-center"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2"><path d="M21 2v6h-6"></path><path d="M3 12a9 9 0 0 1 15-6.7L21 8"></path><path d="M3 22v-6h6"></path><path d="M21 12a9 9 0 0 1-15 6.7L3 16"></path></svg>
                      重新尝试生成
                    </button>
                  </div>
                ) : generatedImageUrl ? (
                    <div className="relative group max-w-full max-h-full flex flex-col items-center">
                      <img 
                        src={generatedImageUrl} 
                        alt="Generated" 
                        className="max-h-full max-w-full object-contain rounded-2xl cursor-pointer block"
                        onClick={() => setPreviewImageUrl(generatedImageUrl)}
                      />
                      <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity bg-black/70 p-1.5 rounded-lg backdrop-blur-sm">
                         <button onClick={e => { e.stopPropagation(); setImagePrompt(""); setReferenceImages([{ url: generatedImageUrl, mimeType: 'image/jpeg' }]); }} className="p-1.5 text-white hover:text-green-300" title="编辑"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg></button>
                         <button onClick={e => { e.stopPropagation(); setViewedPrompt(imagePrompt); }} className="p-1.5 text-white hover:text-yellow-300" title="查看提示词"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"></path><circle cx="12" cy="12" r="3"></circle></svg></button>
                         <button onClick={e => { e.stopPropagation(); handleDownloadImage(generatedImageUrl); }} className="p-1.5 text-white hover:text-blue-300" title="下载"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg></button>
                         <button onClick={e => { e.stopPropagation(); removeHistoryImage(generatedImageUrl); }} className="p-1.5 text-white hover:text-red-300" title="删除"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path></svg></button>
                      </div>
                    </div>
                ) : (
                  <div className="text-gray-400 text-center">
                    <ImageIcon className="w-20 h-20 mx-auto mb-4" />
                    <p className="text-lg font-medium">在左侧输入提示词生成效果图</p>
                  </div>
                )}
              </div>
            </div>

            {/* AI History Panel */}
            <div className="flex-1 bg-white border-l border-gray-200 flex flex-col overflow-hidden">
              <div className="p-4 border-b border-gray-200 font-bold text-gray-700">生成历史</div>
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {historyImages.map((hist, idx) => (
                  <div key={idx} className="group relative rounded-xl overflow-hidden border border-gray-200 aspect-video hover:border-blue-400 transition-colors cursor-pointer" onClick={() => setPreviewImageUrl(hist.url)}>
                    <img src={hist.url} alt={`History ${idx}`} className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-all flex flex-col p-3">
                       <div className="flex gap-1 justify-end ml-auto bg-black/60 p-1.5 rounded-lg backdrop-blur-sm">
                         <button onClick={e => { e.stopPropagation(); setImagePrompt(""); setReferenceImages([{ url: hist.url, mimeType: 'image/jpeg' }]); }} className="p-1.5 text-white hover:text-green-300" title="编辑"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg></button>
                         <button onClick={e => { e.stopPropagation(); setViewedPrompt(hist.prompt); }} className="p-1.5 text-white hover:text-yellow-300" title="查看提示词"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"></path><circle cx="12" cy="12" r="3"></circle></svg></button>
                         <button onClick={e => { e.stopPropagation(); handleDownloadImage(hist.url); }} className="p-1.5 text-white hover:text-blue-300" title="下载"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg></button>
                         <button onClick={e => { e.stopPropagation(); removeHistoryImage(hist.url); }} className="p-1.5 text-white hover:text-red-300" title="删除"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path></svg></button>
                       </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
        </div>
      )}

      {/* Modals */}
      {viewedPrompt !== null && (
        <div className="fixed inset-0 backdrop-blur-md bg-black/40 flex items-center justify-center p-4 z-[130]" onClick={() => setViewedPrompt(null)}>
          <div className="bg-white p-6 rounded-2xl max-w-xl w-full relative shadow-2xl border border-gray-100 flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-bold flex items-center text-gray-800">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2 text-blue-600"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                生成提示词
              </h3>
              <button onClick={() => setViewedPrompt(null)} className="text-gray-400 hover:text-gray-600 transition-colors">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
              </button>
            </div>
            
            <div className="bg-gray-50 rounded-xl p-4 mb-6 border border-gray-100 text-gray-700 text-sm leading-relaxed max-h-60 overflow-y-auto w-full break-words whitespace-pre-wrap select-text">
              {viewedPrompt}
            </div>

            <div className="flex justify-end gap-3">
              <button 
                onClick={() => {
                  navigator.clipboard.writeText(viewedPrompt);
                  setToastMessage("已复制提示词");
                  setTimeout(() => setToastMessage(null), 2000);
                }} 
                className="px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors flex items-center text-sm font-medium"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"></rect><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path></svg>
                一键复制
              </button>
              <button 
                onClick={() => {
                  setImagePrompt(viewedPrompt);
                  setViewedPrompt(null);
                  setToastMessage("已发送到输入框");
                  setTimeout(() => setToastMessage(null), 2000);
                }} 
                className="px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors flex items-center text-sm font-medium"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2"><path d="m22 2-7 20-4-9-9-4Z"></path><path d="M22 2 11 13"></path></svg>
                发送到输入框
              </button>
            </div>
          </div>
        </div>
      )}

      {(view === 'quote' || view === 'ai') && (
        <div className="text-center py-6 text-sm text-gray-400 font-medium">
          本应用由<span className="text-[#502AFF]">viva-api（微信）</span>提供技术支持，欢迎各厂商前来合作。
        </div>
      )}

      {showHistoryModal && (
        <div className="fixed inset-0 backdrop-blur-md bg-black/30 flex items-center justify-center p-4 z-[200]" onClick={() => setShowHistoryModal(false)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200" onClick={e => e.stopPropagation()}>
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50 flex-shrink-0">
              <h3 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                <History size={22} className="text-blue-600" />
                历史报价记录
              </h3>
              <button onClick={() => setShowHistoryModal(false)} className="text-gray-400 hover:text-gray-600 p-1.5 hover:bg-gray-200 rounded-full transition-colors">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-4 bg-white flex flex-col no-scrollbar">
              {savedQuotes.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-gray-400 py-12">
                  <History size={48} className="mb-4 opacity-50" />
                  <p>暂无历史报价记录</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {savedQuotes.map((quote) => (
                    <div key={quote.id} id={`history-card-${quote.id}`} className="border border-gray-200 rounded-xl p-4 hover:border-blue-300 transition-colors shadow-sm bg-white relative group mb-4">
                      <div className="absolute right-4 top-4 flex gap-2 export-hide">
                        <button 
                          onClick={() => downloadHistoryQuote(quote.id)}
                          title="下载这份报价为图片"
                          className="p-2 justify-center items-center text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors opacity-0 group-hover:opacity-100 flex"
                        >
                          <Download size={18} />
                        </button>
                        <button 
                          onClick={() => {
                            const newHistory = savedQuotes.filter(q => q.id !== quote.id);
                            setSavedQuotes(newHistory);
                            localStorage.setItem('viva_quotes_history', JSON.stringify(newHistory));
                          }}
                          title="删除记录"
                          className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors opacity-0 group-hover:opacity-100 flex"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                      <h4 className="font-bold text-gray-800 mb-2">{quote.name}</h4>
                      <p className="text-sm text-gray-500 mb-4">{new Date(quote.timestamp).toLocaleDateString()} {new Date(quote.timestamp).toLocaleTimeString()}</p>
                      
                      {quote.contentImage && (
                        <div className="mb-4 bg-white p-2 rounded-xl border border-gray-100 shadow-sm flex items-center justify-center min-h-[100px] overflow-hidden">
                          <img 
                            src={quote.contentImage} 
                            alt="报价总内容预览" 
                            className="max-w-full max-h-[300px] object-contain rounded border-none shadow-sm"
                          />
                        </div>
                      )}

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
                        <div className="bg-white p-3 rounded-lg border border-gray-100 text-center">
                          <div className="text-xs text-gray-500 mb-1">总件数</div>
                          <div className="font-bold text-gray-800">{quote.items.length} 件</div>
                        </div>
                        <div className="bg-white p-3 rounded-lg border border-gray-100 text-center">
                          <div className="text-xs text-gray-500 mb-1">总字围</div>
                          <div className="font-bold text-gray-800">{quote.totalLength ? quote.totalLength.toFixed(1) : 0} cm</div>
                        </div>
                        <div className="bg-white p-3 rounded-lg border border-gray-100 text-center">
                          <div className="text-xs text-gray-500 mb-1">总面积</div>
                          <div className="font-bold text-gray-800">{quote.totalArea ? quote.totalArea.toFixed(2) : 0} ㎡</div>
                        </div>
                        <div className="bg-white p-3 rounded-lg border border-blue-100 bg-blue-50/30 text-center shadow-sm">
                          <div className="text-xs text-blue-600 font-medium mb-1">总金额</div>
                          <div className="font-black text-blue-600">¥ {quote.totalPrice.toFixed(2)}</div>
                        </div>
                      </div>
                      
                      <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-gray-50/80 text-gray-500 border-b border-gray-100 whitespace-nowrap">
                            <tr>
                              <th className="px-3 py-2 font-medium w-12 text-center">序号</th>
                              <th className="px-3 py-2 font-medium">报价对象</th>
                              <th className="px-3 py-2 font-medium">元素类型</th>
                              <th className="px-3 py-2 font-medium">产品类别</th>
                              <th className="px-3 py-2 font-medium">实际尺寸(cm)</th>
                              <th className="px-3 py-2 font-medium">计价数值</th>
                              <th className="px-3 py-2 font-medium">单价</th>
                              <th className="px-3 py-2 font-medium">增费项目</th>
                              <th className="px-3 py-2 font-medium text-right">金额</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-50">
                            {quote.items.map((item, i) => (
                              <tr key={i} className="hover:bg-gray-50">
                                <td className="px-3 py-2 text-gray-500 text-center">{i + 1}</td>
                                <td className="px-3 py-2 align-middle">
                                  <div className="flex items-center justify-center">
                                    {item.thumbnailUrl ? (
                                      <div className="w-10 h-10 bg-white border border-gray-200 rounded overflow-hidden flex items-center justify-center shrink-0">
                                        <img src={item.thumbnailUrl} alt="预览" className="max-w-full max-h-full object-contain" />
                                      </div>
                                    ) : (
                                      <span className="text-gray-400 text-xs truncate max-w-[60px]" title={item.name}>{item.name.replace(/^path_|^g_/, '')}</span>
                                    )}
                                  </div>
                                </td>
                                <td className="px-3 py-2 text-gray-500">
                                  {item.type === 'chinese' ? '中文' : item.type === 'english' ? '英文' : item.type === 'logo' ? '标志LOGO' : item.type === 'other' ? '其他' : item.type}
                                </td>
                                <td className="px-3 py-2 text-gray-500">{item.itemProduct?.name || '-'}</td>
                                <td className="px-3 py-2 text-gray-500">{item.width.toFixed(1)} x {item.height.toFixed(1)}</td>
                                <td className="px-3 py-2 text-gray-500">{item.formula || '-'}</td>
                                <td className="px-3 py-2 text-gray-500">¥{(item.unitPrice || 0).toFixed(2)}</td>
                                <td className="px-3 py-2 text-gray-500">{(item.selectedAddons || []).join('、') || '-'}</td>
                                <td className="px-3 py-2 font-medium text-gray-800 text-right">¥{((item.itemBasePrice || 0) + (item.itemAddonPrice || 0)).toFixed(2)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            
          </div>
        </div>
      )}

      {showRules && (
        <div className="fixed inset-0 backdrop-blur-md bg-white/20 flex items-center justify-center p-4 z-[120]" onClick={() => setShowRules(false)}>
          <div className="bg-white p-6 rounded-lg max-w-2xl w-full relative shadow-2xl border border-gray-100" onClick={e => e.stopPropagation()}>
            <button onClick={() => setShowRules(false)} className="absolute top-2 right-2 text-gray-500 hover:text-gray-700 text-2xl">&times;</button>
            <h3 className="text-xl font-bold mb-4 flex items-center">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2 text-blue-600"><circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
              广告字算量规则
            </h3>
            <div className="space-y-4 text-sm text-gray-600 font-medium leading-relaxed">
              <div className="flex gap-3">
                <div className="w-6 h-6 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0 font-bold text-xs">1</div>
                <p>当字的宽度、高度均＜100cm时，取宽、高中数值较大的一边计算价格（单位：cm）；</p>
              </div>
              <div className="flex gap-3">
                <div className="w-6 h-6 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0 font-bold text-xs">2</div>
                <p>当字的宽度或高度其中一边≥100cm时，取宽、高中数值较大的一边计算价格（单位：cm）；</p>
              </div>
              <div className="flex gap-3">
                <div className="w-6 h-6 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0 font-bold text-xs">3</div>
                <p>当字的宽度、高度均≥100cm时，按 “宽度 × 高度” 的实际面积计算价格（单位：㎡）；</p>
              </div>
              <div className="flex gap-3">
                <div className="w-6 h-6 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0 font-bold text-xs">4</div>
                <p>当宽高比例 ≥ 10:1 时，计价数值按 1/2 计算；当宽高比例 ≥ 20:1 时，计价数值按 1/3 计算。</p>
              </div>
              <div className="mt-4">
                <img src="/slgz.webp" alt="算量规则说明" className="w-full rounded-lg" referrerPolicy="no-referrer" />
              </div>
            </div>
            <button onClick={() => setShowRules(false)} className="w-full mt-6 bg-blue-600 text-white py-2 rounded font-bold">知道了</button>
          </div>
        </div>
      )}

      {showLegend && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-[110]" onClick={() => setShowLegend(false)}>
          <div className="bg-white rounded-3xl max-w-[83vw] w-full max-h-[83vh] overflow-hidden flex flex-col shadow-2xl border border-gray-100" onClick={e => e.stopPropagation()}>
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h3 className="text-2xl font-black text-gray-800 flex items-center">
                <svg className="mr-3 text-red-600" xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="9" y1="21" x2="9" y2="9"></line></svg>
                广告字图例展示
              </h3>
              <button onClick={() => setShowLegend(false)} className="p-2.5 hover:bg-gray-200 rounded-full transition-all text-gray-400 hover:text-gray-600 hover:rotate-90">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 bg-gray-50">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {products.map((p) => (
                  <div key={p.id} className="group border border-gray-200 rounded-2xl overflow-hidden hover:shadow-2xl transition-all hover:-translate-y-1 bg-white flex flex-col">
                    <div 
                      className="aspect-[4/3] bg-white relative flex items-center justify-center overflow-hidden border-b border-gray-100 cursor-zoom-in"
                      onClick={() => setPreviewImageUrl(p.image)}
                    >
                      <div className="w-full h-full flex items-center justify-center">
                        <img 
                          src={p.image}
                          alt={p.name} 
                          className="w-full h-full object-cover group-hover:scale-110 transition-all duration-700"
                          referrerPolicy="no-referrer"
                          loading="eager"
                          onError={(e) => {
                            const target = e.target as HTMLImageElement;
                            console.error(`Failed to load image: ${p.image}`);
                            // target.src = '/images/placeholder.webp'; // Optional: add a real placeholder later
                          }}
                        />
                      </div>
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/5 transition-colors flex items-center justify-center">
                      </div>
                    </div>
                    <div className="p-4 text-center flex-1 flex flex-col justify-between bg-white">
                      <div className="mb-4">
                        <h4 className="font-black text-gray-800 text-lg mb-2 px-2 min-h-[2.5rem] flex items-center justify-center line-clamp-2 leading-tight tracking-tight">{p.name}</h4>
                      </div>
                      <button 
                        onClick={() => {
                          setMarkProduct(p.id);
                          setRects(prev => prev.map(r => ({ ...r, productId: p.id })));
                          setShowLegend(false);
                        }}
                        className="w-full py-3.5 bg-red-600 text-white rounded-xl font-black text-base hover:bg-red-700 shadow-xl shadow-red-100 transition-all active:scale-95 mt-auto"
                      >
                        选择此款报价方案
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="p-4 border-t border-gray-100 text-center text-xs text-gray-400 font-medium">
              点击“选择此款”可直接切换当前报价方案
            </div>
          </div>
        </div>
      )}

      {showRequirements && (
        <div className="fixed inset-0 backdrop-blur-md bg-white/20 flex items-center justify-center p-4 z-50" onClick={() => setShowRequirements(false)}>
          <div className="bg-white p-6 rounded-lg max-w-2xl w-full relative shadow-2xl border border-gray-100" onClick={e => e.stopPropagation()}>
            <button onClick={() => setShowRequirements(false)} className="absolute top-2 right-2 text-gray-500 hover:text-gray-700 text-2xl">&times;</button>
            <h3 className="text-xl font-bold mb-4">SVG上传要求</h3>
            <div className="space-y-4 text-sm text-gray-600">
              <ul className="list-decimal list-inside space-y-2">
                <li>为了确保精准算量，每个字必须拆分成独立的字；</li>
                <li>文件最好是原比例尺寸而且必须转曲；</li>
                <li>将CDR文件导出为SVG格式后上传；</li>
                <li>上传内容只需保留要算量的内容，如下图。</li>
              </ul>
              <div className="mt-4">
                <img 
                  src="/scsl.webp" 
                  alt="上传要求示例" 
                  className="w-full h-auto rounded border border-gray-200"
                />
              </div>
            </div>
            <button onClick={() => setShowRequirements(false)} className="w-full mt-6 bg-blue-600 text-white py-2 rounded font-bold">知道了</button>
          </div>
        </div>
      )}

      {/* Image Preview Modal */}
      {previewImageUrl && (
        <div 
          className="fixed inset-0 z-[150] flex items-center justify-center p-4 sm:p-20 bg-black/95 backdrop-blur-md animate-in fade-in duration-200 cursor-pointer"
          onClick={() => setPreviewImageUrl(null)}
        >
          <div className="relative w-full h-full flex items-center justify-center" onClick={e => e.stopPropagation()}>
            <img 
              src={previewImageUrl} 
              className="max-w-full max-h-full object-contain shadow-2xl border border-black" 
              alt="Preview"
              onClick={() => setPreviewImageUrl(null)}
            />
            <button 
              onClick={() => setPreviewImageUrl(null)}
              className="absolute top-4 right-[calc(1rem+25px)] p-3 bg-red-600/80 hover:bg-red-700 text-white rounded-full transition-all shadow-xl z-[110]"
              title="关闭"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>
        </div>
      )}
      {showApiKeyModal && (
        <div className="fixed inset-0 backdrop-blur-md bg-black/30 flex items-center justify-center p-4 z-[200]" onClick={() => setShowApiKeyModal(false)}>
          <div className="bg-white p-6 rounded-2xl max-w-sm w-full relative shadow-2xl border border-gray-100" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-5">
              <h3 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                <Settings size={22} className="text-blue-600" />
                API 设置
              </h3>
              <button onClick={() => setShowApiKeyModal(false)} className="text-gray-400 hover:text-gray-600 transition-colors">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-normal text-gray-500 mb-2">请凭订单截图联系厂家客服获取API Key</label>
                <div className="relative">
                  <input 
                    type={showApiKey ? "text" : "password"} 
                    value={customApiKey} 
                    onChange={e => setCustomApiKey(e.target.value)} 
                    placeholder="请输入厂家提供的API Key" 
                    className="w-full p-3 pr-12 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm" 
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey(!showApiKey)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-gray-600 transition-colors"
                  >
                    {showApiKey ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {/* Customer Service QR Code Section */}
              <div className="bg-gray-50 p-4 rounded-xl border border-dashed border-gray-200">
                <div className="flex justify-center gap-4">
                  {(currentManufacturer?.qrcodes || []).length > 0 ? (
                    currentManufacturer?.qrcodes.map((qr, idx) => (
                      <div key={idx} className="flex flex-col items-center">
                        <div className="bg-white p-2 border border-blue-50 rounded-xl shadow-lg hover:scale-105 transition-transform">
                          <img 
                            src={qr.url} 
                            alt={qr.label} 
                            className="w-32 h-32 rounded-lg object-contain"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="flex flex-col items-center">
                      <div className="bg-white p-2 border border-blue-50 rounded-xl shadow-lg hover:scale-105 transition-transform">
                        <img 
                          src="https://api.apifox.com/api/v1/projects/7991410/resources/639245/image-preview" 
                          alt="微信客服" 
                          className="w-32 h-32 rounded-lg object-contain"
                          referrerPolicy="no-referrer"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <button 
                onClick={() => { 
                  localStorage.setItem('viva_api_key', customApiKey); 
                  setShowApiKeyModal(false); 
                  showToast('API Key 设置已保存'); 
                }} 
                className="w-full py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-colors shadow-lg shadow-blue-600/20"
              >
                保存设置
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Preload Product Images and Example Image */}
      <div className="hidden" aria-hidden="true">
        {products.map(p => (
          <img key={p.id} src={p.image} alt="" referrerPolicy="no-referrer" />
        ))}
        <img src="https://api.apifox.com/api/v1/projects/7991410/resources/639241/image-preview" alt="" referrerPolicy="no-referrer" />
      </div>
      {/* Global Toast Notification */}
      {toastMessage && (
        <div className="fixed top-6 right-6 z-[200] bg-gray-800 text-white px-5 py-3 rounded-xl shadow-2xl font-medium text-sm animate-in fade-in slide-in-from-top-4 flex items-center">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2 text-green-400"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
          {toastMessage}
        </div>
      )}
    </div>
  );
}
