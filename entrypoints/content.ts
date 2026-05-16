
interface VariableMapping {
  id: string;
  keyMatch: string; // Used to reliably match against the element later
  displayName: string; // Discovered display name via heuristics
  value: string;
}

interface Rule {
  urlPattern: string;
  variables: VariableMapping[];
}

export default defineContentScript({
  matches: ['<all_urls>'],
  main() {
    const fuzzMatch = (str1: string, str2: string) => {
      const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
      const n1 = normalize(str1);
      const n2 = normalize(str2);
      if (!n1 || !n2) return false;
      return n1.includes(n2) || n2.includes(n1);
    };

    const getFieldHeuristics = (input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): { keyMatch: string; displayName: string } => {
      const id = input.id || '';
      const name = input.name || '';
      const placeholder = (input as HTMLInputElement).placeholder || '';
      const ariaLabel = input.getAttribute('aria-label') || '';
      const className = typeof input.className === 'string' ? input.className : '';
      
      let labelText = '';
      if (id) {
        try {
          // Use CSS.escape with fallback to prevent crashes if the ID contains special characters
          const escapedId = (typeof CSS !== 'undefined' && CSS.escape) ? CSS.escape(id) : id.replace(/([!"#$%&'()*+,.\/:;<=>?@\[\\\]^`{|}~])/g, "\\$1");
          const label = document.querySelector(`label[for="${escapedId}"]`);
          if (label) labelText = (label as HTMLElement).innerText || '';
        } catch (e) {}
      }
      if (!labelText && input.parentElement && input.parentElement.tagName.toLowerCase() === 'label') {
        labelText = (input.parentElement as HTMLElement).innerText;
      }

      // Generate a comprehensive fuzzy string for future auto-filling
      const keyMatch = `${id} ${name} ${placeholder} ${ariaLabel} ${className} ${labelText}`.trim();
      
      // Determine best human-readable name to show in the popup
      let displayName = labelText.trim() || ariaLabel.trim() || placeholder.trim() || name.trim() || id.trim() || className.trim() || 'Unknown Field';
      if (displayName.length > 50) displayName = displayName.substring(0, 50) + '...';

      return { keyMatch, displayName };
    };

    // Auto-filler mechanism
    const attemptAutofill = () => {
      if (!chrome?.storage?.sync) return;
      chrome.storage.sync.get('pikaRules', (data: any) => {
        const rules: Rule[] = data.pikaRules || [];
        const currentUrl = window.location.href;
        
        const matchedRules = rules.filter(r => {
          try {
            const escaped = r.urlPattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\*/g, '.*');
            const regex = new RegExp('^' + escaped + '$');
            return regex.test(currentUrl);
          } catch(e) { return false; }
        });

        if (matchedRules.length === 0) return;

        let activeVariables: VariableMapping[] = [];
        matchedRules.forEach(rule => {
          activeVariables = [...activeVariables, ...rule.variables];
        });

        if (activeVariables.length === 0) return;

        const inputs = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input:not([type="hidden"]):not([type="submit"]):not([type="button"]), textarea, select');
        
        inputs.forEach(input => {
          const { keyMatch } = getFieldHeuristics(input);

          activeVariables.forEach(v => {
            if (fuzzMatch(keyMatch, v.keyMatch)) {
              if (input.type === 'checkbox' || input.type === 'radio') {
                if (input.value.toLowerCase() === v.value.toLowerCase()) {
                  (input as HTMLInputElement).checked = true;
                }
              } else {
                input.value = v.value;
              }
              input.dispatchEvent(new Event('input', { bubbles: true }));
              input.dispatchEvent(new Event('change', { bubbles: true }));
            }
          });
        });
      });
    };

    // Execute autofill reliably
    if (document.readyState === 'complete') {
      attemptAutofill();
    } else {
      window.addEventListener('load', attemptAutofill);
    }
    setTimeout(attemptAutofill, 2000);
    setTimeout(attemptAutofill, 5000);

    // MESSAGE LISTENER for the POPUP
    if (chrome?.runtime?.onMessage) {
      chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (request?.action === 'SCAN_FIELDS') {
          const inputs = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
            'input:not([type="hidden"]):not([type="submit"]):not([type="button"]), textarea, select'
          );

          const discoveredFields = Array.from(inputs).map(input => {
            const { keyMatch, displayName } = getFieldHeuristics(input);
            let currentValue = input.value || '';
            if (input.type === 'checkbox' || input.type === 'radio') {
              currentValue = (input as HTMLInputElement).checked ? input.value : '';
            }

            return {
              id: '_' + Math.random().toString(36).slice(2, 11),
              keyMatch,
              displayName,
              value: currentValue 
            } as VariableMapping;
          });
          
          const uniqueDetectedFields = discoveredFields.filter((v, i, a) => a.findIndex(t => t.keyMatch === v.keyMatch) === i);
          
          sendResponse({ success: true, fields: uniqueDetectedFields });
        } else if (request?.action === 'EXECUTE_AUTOFILL') {
          attemptAutofill();
          sendResponse({ success: true });
        }
      });
    }
  },
});
