import os
import re

ENGINE_DIR = r"C:\Users\ninja\OneDrive\Desktop\pokemon dnd\Pokemon Dnd Manager\pokemon-dnd-app\src"

# Common hardcoded patterns
PATTERNS = {
    "Inline Array Includes (Potential list of moves/items/types)": re.compile(
        r"\[\s*['\"][a-zA-Z0-9_-]+['\"](?:\s*,\s*['\"][a-zA-Z0-9_-]+['\"]){1,}\s*\]\.includes\("
    ),
    "Hardcoded Type Checks (e.g. === 'grass')": re.compile(
        r"===\s*['\"](?:normal|fire|water|electric|grass|ice|fighting|poison|ground|flying|psychic|bug|rock|ghost|dragon|dark|steel|fairy)['\"]",
        re.IGNORECASE
    ),
    "Hardcoded Status Checks (e.g. === 'burn')": re.compile(
        r"===\s*['\"](?:burn|burned|poison|poisoned|paralysis|paralyzed|freeze|frozen|sleep|asleep|confused|confusion)['\"]",
        re.IGNORECASE
    ),
    "Hardcoded Stat Stage Dicts": re.compile(
        r"\{\s*hp:\s*\d+,\s*attack:\s*\d+,\s*defense:\s*\d+"
    ),
    "Hardcoded Item Comparisons": re.compile(
        r"\b(?:held_?item|item_?id|item_?key|item)\s*(?:===|==|!==|!=)\s*['\"][a-z0-9_-]+['\"]",
        re.IGNORECASE
    ),
    "Hardcoded Ability Comparisons": re.compile(
        r"\b(?:ability_?id|ability_?name|ability)\s*(?:===|==|!==|!=)\s*['\"][a-z0-9_-]+['\"]",
        re.IGNORECASE
    ),
    "Hardcoded Move Comparisons": re.compile(
        r"\b(?:move_?name|move_?id|move)\s*(?:===|==|!==|!=)\s*['\"][a-z0-9_-]+['\"]",
        re.IGNORECASE
    ),
    "Hardcoded Weather/Terrain Comparisons": re.compile(
        r"\b(?:weather|terrain)\s*(?:===|==|!==|!=)\s*['\"][a-z0-9_-]+['\"]",
        re.IGNORECASE
    ),
    "Hardcoded Field/Hazard/Weather Literals": re.compile(
        r"['\"\b](?:stealth\s*rock|spikes|toxic\s*spikes|sticky\s*web|trick\s*room|magic\s*room|wonder\s*room|gravity|sandstorm|hail|snow|rain|sunny|clear|grassy|electric|misty|psychic)['\"]",
        re.IGNORECASE
    ),
    "Hardcoded Stat Name Comparisons": re.compile(
        r"\b(?:stat|stat_?name|target_?stat)\s*(?:===|==|!==|!=)\s*['\"][a-z0-9_-]+['\"]",
        re.IGNORECASE
    )
}

def scan_files():
    findings = []
    for root, dirs, files in os.walk(ENGINE_DIR):
        # Skip node_modules, dist, __tests__
        if any(x in root for x in ["node_modules", "dist", "__tests__", ".kilo"]):
            continue
            
        for file in files:
            if not file.endswith((".ts", ".tsx")):
                continue
                
            file_path = os.path.join(root, file)
            try:
                with open(file_path, "r", encoding="utf-8") as f:
                    lines = f.readlines()
                    
                for idx, line in enumerate(lines):
                    for name, pattern in PATTERNS.items():
                        matches = pattern.findall(line)
                        if matches:
                            findings.append({
                                "file": os.path.relpath(file_path, ENGINE_DIR),
                                "line_num": idx + 1,
                                "type": name,
                                "match": matches[0],
                                "snippet": line.strip()
                            })
            except Exception as e:
                pass
    return findings

if __name__ == "__main__":
    results = scan_files()
    output_path = r"C:\Users\ninja\.gemini\antigravity\brain\0f8b3694-6d4a-4ca9-9300-2899accc4368\scanner_findings.md"
    
    print(f"Found {len(results)} potential hardcoded spots. Writing full report to {output_path}...")
    
    with open(output_path, "w", encoding="utf-8") as out:
        out.write("# Codebase Hardcoding Scanner Results\n\n")
        out.write(f"Found **{len(results)}** potential hardcoded type, status, or move properties.\n\n")
        
        current_file = None
        for r in sorted(results, key=lambda x: (x["file"], x["line_num"])):
            if r["file"] != current_file:
                out.write(f"\n### File: `{r['file']}`\n\n")
                out.write("| Line | Scan Category | Match | Match Snippet |\n")
                out.write("|------|---------------|-------|---------------|\n")
                current_file = r["file"]
            
            clean_snippet = r["snippet"].replace("|", "\\|").replace("\n", " ")
            out.write(f"| {r['line_num']} | {r['type']} | `{r['match']}` | `{clean_snippet[:100]}` |\n")
            
    print("Done!")

