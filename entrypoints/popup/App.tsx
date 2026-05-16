import { useState, useEffect } from 'react';

interface VariableMapping {
  id: string;
  keyMatch: string;
  displayName?: string;
  value: string;
}

interface Rule {
  urlPattern: string;
  variables: VariableMapping[];
}

function App() {
  const [currentUrl, setCurrentUrl] = useState<string>('');
  const [urlPattern, setUrlPattern] = useState<string>('');
  const [variables, setVariables] = useState<VariableMapping[]>([]);
  const [detectedFields, setDetectedFields] = useState<VariableMapping[]>([]);
  const [savedStatus, setSavedStatus] = useState<string>('');
  const [isScanning, setIsScanning] = useState<boolean>(true);

  useEffect(() => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const activeTab = tabs[0];
      if (activeTab && activeTab.url && activeTab.id) {
        const urlObj = new URL(activeTab.url);
        const defaultPattern = `${urlObj.origin}${urlObj.pathname}*`;
        setCurrentUrl(activeTab.url);

        chrome.storage.sync.get('pikaRules', (data: any) => {
          const rules: Rule[] = data.pikaRules || [];
          const existingRule = rules.find((r) => {
            try {
              const escaped = r.urlPattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\*/g, '.*');
              return activeTab.url?.match(new RegExp('^' + escaped + '$'));
            } catch (e) {
              return false;
            }
          });
          
          let savedVariables: VariableMapping[] = [];
          
          if (existingRule) {
            setUrlPattern(existingRule.urlPattern);
            savedVariables = existingRule.variables || [];
          } else {
            setUrlPattern(defaultPattern);
          }

          // Now, request live DOM variables from the Content Script
          chrome.tabs.sendMessage(activeTab.id as number, { action: 'SCAN_FIELDS' }, (response: any) => {
            setIsScanning(false);
            if (response && response.success && response.fields) {
              const incomingFields: VariableMapping[] = response.fields;
              setDetectedFields(incomingFields);
              
              // Merge detected fields with saved ones (Saved ones override detected properties)
              const mergedVariables = [...savedVariables];
              
              incomingFields.forEach(detected => {
                const alreadyExists = mergedVariables.find(v => v.keyMatch === detected.keyMatch);
                if (!alreadyExists) {
                  mergedVariables.push({ ...detected, value: '' });
                } else if (!alreadyExists.displayName) {
                   alreadyExists.displayName = detected.displayName;
                }
              });

              setVariables(mergedVariables);
            } else {
              // Fallback if content script not loaded (e.g. Chrome settings page)
              if (!existingRule) {
                 setVariables([{ id: Date.now().toString(), keyMatch: '', value: '' }]);
              } else {
                 setVariables(savedVariables);
              }
            }
          });
        });
      } else {
         setIsScanning(false);
      }
    });
  }, []);

  const addVariable = () => {
    setVariables([...variables, { id: Date.now().toString(), keyMatch: '', value: '' }]);
  };

  const removeVariable = (id: string) => {
    setVariables(variables.filter((v) => v.id !== id));
  };

  const updateVariable = (id: string, field: keyof VariableMapping, value: string) => {
    setVariables(variables.map(v => v.id === id ? { ...v, [field]: value } : v));
  };

  const saveSettings = () => {
      chrome.storage.sync.get('pikaRules', (data: any) => {
      let rules: Rule[] = data.pikaRules || [];
      
      const remainingRules = rules.filter(r => r.urlPattern !== urlPattern);
      const validVariables = variables.filter(v => v.keyMatch.trim() !== '' && v.value.trim() !== ''); // Save ONLY mapped rules to save extension storage
      
      if (validVariables.length > 0) {
        remainingRules.push({
          urlPattern,
          variables: validVariables
        });
      }
      
      chrome.storage.sync.set({ pikaRules: remainingRules }, () => {
        setSavedStatus('Variables saved!');
        setTimeout(() => setSavedStatus(''), 2500);
      });
    });
  };

  const applyToPage = () => {
    saveSettings();
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const activeTab = tabs[0];
      if (activeTab && activeTab.id) {
        setTimeout(() => {
          chrome.tabs.sendMessage(activeTab.id as number, { action: 'EXECUTE_AUTOFILL' });
        }, 100); // Give saveSettings a brief moment to write to chrome.storage
      }
    });
  };

  return (
    <div className="container" style={{ minWidth: '420px', padding: '16px' }}>
      <h1>Pika</h1>
      
      <div className="glass-panel" style={{ padding: '12px', marginBottom: '16px' }}>
        <div className="input-group" style={{ marginBottom: 0 }}>
          <label>Target URL Pattern</label>
          <input 
            type="text" 
            className="input" 
            value={urlPattern} 
            onChange={(e) => setUrlPattern(e.target.value)} 
          />
        </div>
      </div>
      
      {isScanning && <div style={{ color: '#94a3b8', fontSize: '0.9rem', marginBottom: '16px', textAlign: 'center' }}>Scanning page for fields...</div>}

      <div className="variables-section">
        {variables.map((v, index) => {
          const detectedField = detectedFields.find(df => df.keyMatch === v.keyMatch);
          const hasDifference = detectedField && detectedField.value && detectedField.value !== v.value;

          return (
            <div key={v.id} className="field-mapping" style={{ marginBottom: '8px', padding: '10px' }}>
              <div className="field-mapping-header" style={{ marginBottom: '6px' }}>
                <span style={{ color: '#38bdf8' }}>
                  {v.displayName ? `Detected: ${v.displayName}` : `Manual Field #${index + 1}`}
                </span>
                <button className="delete-btn" onClick={() => removeVariable(v.id)}>X</button>
              </div>
              
              <div className="input-group row" style={{ display: 'flex', gap: '8px', marginBottom: 0 }}>
                <div style={{ flex: 1 }}>
                  {v.displayName ? (
                     // If discovered, hide the technical keyMatch safely off-screen or keep readOnly to show users
                     <input type="text" className="input" value={v.keyMatch} readOnly style={{ opacity: 0.6 }} title="Technical matcher string" />
                  ) : (
                     <input 
                       type="text" 
                       className="input" 
                       value={v.keyMatch} 
                       onChange={(e) => updateVariable(v.id, 'keyMatch', e.target.value)} 
                       placeholder="Match text..."
                     />
                  )}
                </div>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <input 
                    type="text" 
                    className="input" 
                    value={v.value} 
                    onChange={(e) => updateVariable(v.id, 'value', e.target.value)} 
                    placeholder="Auto-fill Value"
                  />
                  {hasDifference && (
                    <button 
                      className="button" 
                      style={{ backgroundColor: 'rgba(2, 132, 199, 0.15)', color: '#38bdf8', border: '1px solid #0284c7', padding: '4px 8px', fontSize: '0.75rem', alignSelf: 'flex-start' }}
                      onClick={() => updateVariable(v.id, 'value', detectedField.value)}
                    >
                      Apply: "{detectedField.value.length > 15 ? detectedField.value.substring(0, 15) + '...' : detectedField.value}"
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {variables.length === 0 && !isScanning && (
          <div style={{ color: '#94a3b8', fontSize: '0.85rem', marginBottom: '16px', textAlign: 'center' }}>
            No editable fields found automatically. Add one manually.
          </div>
        )}
      </div>
      
      <button className="button button-secondary" onClick={addVariable} style={{ marginBottom: '16px', marginTop: '8px' }}>
        + Add Manual Override
      </button>
      
      <div style={{ display: 'flex', gap: '8px' }}>
        <button className="button" onClick={saveSettings} style={{ flex: 1 }}>
          Save Configuration
        </button>
        <button className="button" style={{ flex: 1, backgroundColor: '#0284c7', borderColor: '#0369a1' }} onClick={applyToPage}>
          Apply to Page Now
        </button>
      </div>
      
      {savedStatus && <div className="status-text">{savedStatus}</div>}
    </div>
  );
}

export default App;
