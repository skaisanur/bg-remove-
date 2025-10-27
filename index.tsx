import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createRoot } from 'react-dom/client';
import { GoogleGenAI, Modality } from "@google/genai";

const TRANSPARENT_BG = 'transparent';
const PRESET_COLORS = ['#FFFFFF', '#000000', '#e5e7eb', '#3b82f6', '#ec4899'];

const App = () => {
    const [originalImage, setOriginalImage] = useState<string | null>(null);
    const [originalImageMime, setOriginalImageMime] = useState<string | null>(null);
    const [processedImage, setProcessedImage] = useState<string | null>(null);
    const [backgroundColor, setBackgroundColor] = useState<string>(TRANSPARENT_BG);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [isDragging, setIsDragging] = useState<boolean>(false);

    const fileInputRef = useRef<HTMLInputElement>(null);

    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

    const handleImageUpload = useCallback((files: FileList | null) => {
        if (!files || files.length === 0) return;
        const file = files[0];
        if (!file.type.startsWith('image/')) {
            setError('Please upload a valid image file.');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            setOriginalImage(e.target?.result as string);
            setOriginalImageMime(file.type);
            setProcessedImage(null);
            setError(null);
        };
        reader.readAsDataURL(file);
    }, []);
    
    const handleGenerate = async () => {
        if (!originalImage || !originalImageMime) return;

        setIsLoading(true);
        setError(null);

        try {
            const base64Data = originalImage.split(',')[1];
            
            let promptText = 'Segment the main subject from the background. Make the background of the image transparent. Output a PNG file with an alpha channel. The subject should not be altered.';
            if (backgroundColor !== TRANSPARENT_BG) {
                promptText = `Segment the main subject from the background and replace the background with a solid color of this hex code: ${backgroundColor}. The subject should not be altered.`;
            }

            const response = await ai.models.generateContent({
                model: 'gemini-2.5-flash-image',
                contents: {
                    parts: [{
                        inlineData: {
                            data: base64Data,
                            mimeType: originalImageMime,
                        },
                    }, {
                        text: promptText,
                    }, ],
                },
                config: {
                    responseModalities: [Modality.IMAGE],
                },
            });

            const firstPart = response.candidates?.[0]?.content?.parts?.[0];
            if (firstPart && firstPart.inlineData) {
                const newBase64 = firstPart.inlineData.data;
                const newMimeType = firstPart.inlineData.mimeType;
                setProcessedImage(`data:${newMimeType};base64,${newBase64}`);
            } else {
                 throw new Error("Couldn't process the image. Please try another one.");
            }
        } catch (e: any) {
            setError(`Error: ${e.message}`);
            console.error(e);
        } finally {
            setIsLoading(false);
        }
    };
    
    const handleColorChange = (newColor: string) => {
        setBackgroundColor(newColor);
        // If an image has already been processed, changing the color
        // resets it, prompting the user to generate again with the new color.
        if (processedImage) {
            setProcessedImage(null);
        }
    };

    const handleDownload = () => {
        if (!processedImage) return;
        const link = document.createElement('a');
        const mimeType = processedImage.substring(5, processedImage.indexOf(';'));
        const extension = mimeType.split('/')[1] || 'png';
        link.download = `generated-image.${extension}`;
        link.href = processedImage;
        link.click();
    };

    const resetState = () => {
        setOriginalImage(null);
        setOriginalImageMime(null);
        setProcessedImage(null);
        setIsLoading(false);
        setError(null);
        setBackgroundColor(TRANSPARENT_BG);
        if(fileInputRef.current) fileInputRef.current.value = "";
    };
    
    const dragEvents = {
        onDragEnter: (e: React.DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(true);
        },
        onDragLeave: (e: React.DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(false);
        },
        onDragOver: (e: React.DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            e.stopPropagation();
        },
        onDrop: (e: React.DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(false);
            handleImageUpload(e.dataTransfer.files);
        },
    };

    return (
        <div className="container">
            <header className="header">
                <h1 className="title">AI Background Remover</h1>
                <p className="subtitle">Upload an image, choose a new background, and generate your final result.</p>
            </header>

            {error && <div className="error-banner">{error}</div>}

            {!originalImage ? (
                <div 
                    style={{...styles.uploadBox, ...(isDragging ? styles.uploadBoxDragging : {})}}
                    className="upload-box"
                    onClick={() => fileInputRef.current?.click()}
                    {...dragEvents}
                    role="button"
                    tabIndex={0}
                    aria-label="Upload image"
                >
                    <input
                        type="file"
                        ref={fileInputRef}
                        onChange={(e) => handleImageUpload(e.target.files)}
                        accept="image/*"
                        style={{ display: 'none' }}
                        aria-hidden="true"
                    />
                    <svg className="upload-icon" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 16.5V9.75m0 0 3 3m-3-3-3 3M6.75 19.5a4.5 4.5 0 0 1-1.41-8.775 5.25 5.25 0 0 1 10.233-2.33 3 3 0 0 1 3.758 3.848A3.752 3.752 0 0 1 18 19.5H6.75Z" />
                    </svg>
                    <p className="upload-text"><b>Click to upload</b> or drag and drop</p>
                    <p className="upload-hint">PNG, JPG, or WEBP</p>
                </div>
            ) : (
                <>
                    <main className="workspace">
                        <div className="image-card">
                             <div className="image-card-header">
                                <h3>Original</h3>
                                <button onClick={resetState} style={styles.changeImageButton}>Change Image</button>
                            </div>
                            <img src={originalImage} alt="Original" className="image-preview" />
                        </div>

                        <div className="image-card">
                            <div className="image-card-header">
                                <h3>Result</h3>
                            </div>
                             <div className="canvas-container" style={backgroundColor === TRANSPARENT_BG && processedImage ? styles.checkerboard : {}}>
                                {isLoading && (
                                    <div className="loader-overlay">
                                        <div style={styles.spinner}></div>
                                        <p>Removing background...</p>
                                    </div>
                                )}
                                {!processedImage && !isLoading && (
                                    <div className="placeholder">
                                       <p>Choose a background color and click "Generate"</p>
                                    </div>
                                )}
                                {processedImage && <img src={processedImage} alt="Generated result" />}
                            </div>
                        </div>
                    </main>

                    <footer className="controls">
                        <div style={styles.colorOptions}>
                            <label style={styles.label}>Background:</label>
                            <div style={styles.colorPickerContainer}>
                                <input
                                    type="color"
                                    id="bgColor"
                                    value={backgroundColor === TRANSPARENT_BG ? '#ffffff' : backgroundColor}
                                    onChange={(e) => handleColorChange(e.target.value)}
                                    disabled={isLoading}
                                    style={styles.colorInput}
                                />
                            </div>
                            <button 
                                style={{...styles.preset, ...(backgroundColor === TRANSPARENT_BG ? styles.presetActive : {}), ...styles.transparentPreset}}
                                onClick={() => handleColorChange(TRANSPARENT_BG)}
                                disabled={isLoading}
                                aria-label="Transparent background"
                            >
                            </button>
                            {PRESET_COLORS.map(color => (
                                <button
                                    key={color}
                                    style={{...styles.preset, backgroundColor: color, ...(backgroundColor === color ? styles.presetActive : {})}}
                                    onClick={() => handleColorChange(color)}
                                    disabled={isLoading}
                                    aria-label={`Set background to ${color}`}
                                >
                                </button>
                            ))}
                        </div>
                        
                        {!processedImage ? (
                             <button
                                onClick={handleGenerate}
                                disabled={isLoading}
                                className="button"
                                style={styles.primaryButton}
                            >
                                {isLoading ? 'Processing...' : 'Generate'}
                            </button>
                        ) : (
                            <button
                                onClick={handleDownload}
                                disabled={!processedImage || isLoading}
                                className="button"
                                style={styles.secondaryButton}
                            >
                                Download
                            </button>
                        )}
                    </footer>
                </>
            )}
        </div>
    );
};

const styles: { [key: string]: React.CSSProperties } = {
    uploadBoxDragging: {
        backgroundColor: '#eef2ff',
        borderColor: 'var(--primary-color)',
    },
    changeImageButton: {
        fontSize: '0.875rem',
        color: 'var(--primary-color)',
        background: 'none',
        border: 'none',
        cursor: 'pointer',
        fontWeight: 500,
        padding: '0.25rem',
    },
    spinner: {
        border: '4px solid #f3f3f3',
        borderTop: '4px solid var(--primary-color)',
        borderRadius: '50%',
        width: '40px',
        height: '40px',
        animation: 'spin 1s linear infinite',
    },
    primaryButton: {
        backgroundColor: 'var(--primary-color)',
        color: 'white',
        border: '1px solid var(--primary-color)',
    },
    secondaryButton: {
        backgroundColor: 'var(--card-background)',
        color: 'var(--text-color)',
        border: '1px solid var(--border-color)',
    },
    colorOptions: {
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        flex: 1,
    },
    colorPickerContainer: {
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
    },
    label: {
        fontSize: '1rem',
        color: 'var(--subtle-text)',
        fontWeight: 500,
    },
    colorInput: {
        width: '32px',
        height: '32px',
        border: 'none',
        borderRadius: '50%',
        cursor: 'pointer',
        padding: '0',
        backgroundColor: 'transparent',
        overflow: 'hidden',
    },
    checkerboard: {
        backgroundImage: 'linear-gradient(45deg, #ccc 25%, transparent 25%), linear-gradient(-45deg, #ccc 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #ccc 75%), linear-gradient(-45deg, transparent 75%, #ccc 75%)',
        backgroundSize: '20px 20px',
        backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
    },
    preset: {
        width: '28px',
        height: '28px',
        borderRadius: '50%',
        border: '2px solid #ddd',
        cursor: 'pointer',
        transition: 'all 0.2s ease',
        padding: 0,
    },
    presetActive: {
        borderColor: 'var(--primary-color)',
        transform: 'scale(1.1)',
    },
    transparentPreset: {
        backgroundImage: 'linear-gradient(45deg, #ccc 25%, transparent 25%), linear-gradient(-45deg, #ccc 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #ccc 75%), linear-gradient(-45deg, transparent 75%, #ccc 75%)',
        backgroundSize: '14px 14px',
        backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0px',
        backgroundColor: 'white',
    },
    '@keyframes spin': {
        '0%': { transform: 'rotate(0deg)' },
        '100%': { transform: 'rotate(360deg)' },
    },
};

// Add keyframes for spinner animation
const styleSheet = document.styleSheets[0];
try {
  styleSheet.insertRule(`
  @keyframes spin {
      0% { transform: rotate(0deg); }
      100% { transform: rotate(360deg); }
  }`, styleSheet.cssRules.length);
} catch (e) {
  console.warn('Could not insert keyframes rule:', e);
}


const container = document.getElementById('root');
const root = createRoot(container!);
root.render(<App />);