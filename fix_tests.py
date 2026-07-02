import os
import re

for root, _, files in os.walk('src'):
    for f in files:
        if f.endswith('.test.tsx') or f.endswith('.test.ts'):
            path = os.path.join(root, f)
            with open(path, 'r', encoding='utf-8') as file:
                content = file.read()
            orig = content
            content = re.sub(r"import React(?:, \{[^}]*\})? from 'react';\n", '', content)
            content = re.sub(r"import \{ useFirebaseSync \} from '\.\./useFirebaseSync';\n", '', content)
            content = re.sub(r"import \{ createTrainerCategory, deleteTrainerCategory, createTrainer, deleteTrainer, updateTrainer \} from '\.\./\.\./firebase/db';", "import { createTrainerCategory, createTrainer } from '../../firebase/db';", content)
            content = re.sub(r"import \{ getTypeMultiplier \} from '\.\./\.\./\.\./engine/TypeDictionary';\n", '', content)
            content = re.sub(r"import \{ calculateBaseRawDamage \} from '\.\./\.\./\.\./engine/DamageCalculator';\n", '', content)
            content = re.sub(r"\s*let setPlayerTeamIdsMock: any;\n", '', content)
            content = re.sub(r"\s*let setOpponentTeamIdsMock: any;\n", '', content)
            content = re.sub(r"\s*let setCustomOpponentsMock: any;\n", '', content)
            content = re.sub(r"\s*const setPlayerTeamIdsMock = vi\.fn\(\);\n", '', content)
            content = re.sub(r"\s*const setOpponentTeamIdsMock = vi\.fn\(\);\n", '', content)
            content = re.sub(r"\s*const setCustomOpponentsMock = vi\.fn\(\);\n", '', content)
            if content != orig:
                with open(path, 'w', encoding='utf-8') as file:
                    file.write(content)
