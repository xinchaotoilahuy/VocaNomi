use rand::seq::SliceRandom;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{
    collections::{BTreeMap, BTreeSet},
    io::Write,
    path::Path,
};

#[derive(Deserialize)]
pub struct Catalog {
    pub courses: Vec<Course>,
    pub backend: String,
    pub repo: String,
    pub version: u64,
}
#[derive(Deserialize)]
pub struct Course {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub sub: String,
    pub color: String,
    pub prefix: String,
    pub units: Vec<Unit>,
}
#[derive(Deserialize)]
pub struct Unit {
    pub id: String,
    pub no: String,
    pub name: String,
    pub words: Vec<Word>,
}
#[derive(Deserialize)]
pub struct Word {
    pub en: String,
    pub vi: String,
    #[serde(default)]
    pub ipa: String,
    #[serde(default)]
    pub pos: String,
    #[serde(default)]
    pub image: String,
    #[serde(skip)]
    pub key: String,
    #[serde(skip)]
    pub fav: String,
    #[serde(skip)]
    pub search: String,
}

pub fn catalog() -> Catalog {
    let mut c: Catalog =
        serde_json::from_str(include_str!(concat!(env!("OUT_DIR"), "/catalog.json"))).unwrap();
    for course in &mut c.courses {
        index(&mut course.units);
    }
    c
}
pub fn index(units: &mut [Unit]) {
    for u in units {
        for w in &mut u.words {
            w.key = format!("meaning-v2|{}|{}", sense(&w.en), sense(&w.vi));
            w.fav = format!("{}|{}|sense:{}", u.id, w.en, sense(&w.vi));
            w.search = format!("{} {}", w.en, w.vi).to_lowercase();
        }
    }
}
fn sense(s: &str) -> String {
    let mut result = String::new();
    for b in s
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
        .bytes()
    {
        if b.is_ascii_alphanumeric() || b"-_.!~*'()".contains(&b) {
            result.push(b as char)
        } else {
            result.push_str(&format!("%{b:02X}"))
        }
    }
    result
}
type Set = BTreeSet<String>;
#[derive(Default, Serialize, Deserialize, Clone)]
#[serde(default)]
pub struct Marks {
    pub known: Set,
    pub fav: Set,
    // Only send explicit changes, so a whole stale offline snapshot cannot replace another device.
    known_edits: BTreeMap<String, bool>,
    fav_edits: BTreeMap<String, bool>,
}
impl Marks {
    pub fn toggle(&mut self, key: &str, fav: bool) {
        let (set, edits) = if fav {
            (&mut self.fav, &mut self.fav_edits)
        } else {
            (&mut self.known, &mut self.known_edits)
        };
        let yes = !set.remove(key);
        if yes {
            set.insert(key.to_owned());
        }
        edits.insert(key.to_owned(), yes);
    }
    pub fn dirty(&self) -> bool {
        !self.known_edits.is_empty() || !self.fav_edits.is_empty()
    }
    pub fn merge(&mut self, remote: &Marks) {
        self.known = remote.known.clone();
        self.fav = remote.fav.clone();
        for (set, edits) in [
            (&mut self.known, &self.known_edits),
            (&mut self.fav, &self.fav_edits),
        ] {
            for (k, yes) in edits {
                if *yes {
                    set.insert(k.clone());
                } else {
                    set.remove(k);
                }
            }
        }
    }
    pub fn ack(&mut self, sent: &Marks) {
        self.known_edits
            .retain(|k, v| sent.known_edits.get(k) != Some(v));
        self.fav_edits
            .retain(|k, v| sent.fav_edits.get(k) != Some(v));
    }
    pub fn read(data: &Value, p: &str) -> Result<Self, String> {
        let field = |name: &str, default: &str| -> Result<Value, String> {
            let k = format!("{p}{name}");
            let raw = match data.get(&k) {
                None => default,
                Some(x) => x.as_str().ok_or("Dữ liệu không hợp lệ")?,
            };
            serde_json::from_str(raw).map_err(|_| format!("Lỗi dữ liệu {k}"))
        };
        let known =
            serde_json::from_value(field("known", "[]")?).map_err(|_| "Lỗi danh sách đã thuộc")?;
        let fav = field("fav", "{}")?
            .as_object()
            .ok_or("Lỗi danh sách yêu thích")?
            .keys()
            .cloned()
            .collect();
        Ok(Self {
            known,
            fav,
            ..Default::default()
        })
    }
    pub fn patch(&self, progress: &mut Value, p: &str) -> Result<Marks, String> {
        let data = &mut progress["data"];
        if !data.is_object() {
            return Err("Dữ liệu tài khoản không hợp lệ".into());
        }
        let mut merged = self.clone();
        merged.merge(&Self::read(data, p)?);
        if !self.known_edits.is_empty() {
            data[format!("{p}known")] = json!(json!(merged.known).to_string());
        }
        if !self.fav_edits.is_empty() {
            let fav: BTreeMap<_, _> = merged.fav.iter().map(|k| (k, 1)).collect();
            data[format!("{p}fav")] = json!(json!(fav).to_string());
        }
        Ok(merged)
    }
}
#[derive(Serialize, Deserialize, Clone, Copy)]
#[serde(default)]
pub struct Voice {
    pub british: bool,
    pub rate: u16,
    pub slow: u16,
}
impl Default for Voice {
    fn default() -> Self {
        Self {
            british: false,
            rate: 95,
            slow: 45,
        }
    }
}
#[derive(Serialize, Deserialize, Default)]
#[serde(default)]
pub struct State {
    pub course: String,
    pub unit: String,
    pub dark: Option<bool>,
    pub mute_flip: bool,
    pub voice: Voice,
    pub goal: usize,
    pub marks: BTreeMap<String, Marks>,
    pub cursors: BTreeMap<String, usize>,
}
pub fn atomic(path: &Path, data: &[u8]) -> std::io::Result<()> {
    let dir = path.parent().unwrap();
    std::fs::create_dir_all(dir)?;
    let mut file = tempfile::NamedTempFile::new_in(dir)?;
    file.write_all(data)?;
    file.persist(path)?;
    Ok(())
}
impl State {
    pub fn save(&self, path: &Path) -> std::io::Result<()> {
        atomic(path, &serde_json::to_vec(self)?)
    }
    pub fn load(path: &Path) -> std::io::Result<Self> {
        match std::fs::read(path) {
            Ok(b) => Ok(serde_json::from_slice(&b)?),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Self::default()),
            Err(e) => Err(e),
        }
    }
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Mode {
    Meaning,
    English,
    Listening,
    Spelling,
    Speed,
}
#[derive(Clone)]
pub struct Question {
    pub target: usize,
    pub choices: Vec<usize>,
    pub right: usize,
}
pub fn questions(words: &[Word], mode: Mode, mut pool: Vec<usize>) -> Vec<Question> {
    let mut rng = rand::thread_rng();
    pool.shuffle(&mut rng);
    let mut seen = Set::new();
    let english = matches!(mode, Mode::English | Mode::Spelling);
    let answer = |i: usize| {
        if english {
            sense(&words[i].en)
        } else {
            sense(&words[i].vi)
        }
    };
    let mut all: Vec<_> = (0..words.len()).collect();
    let mut result = Vec::new();
    for target in pool {
        let prompt = if english {
            sense(&words[target].vi)
        } else {
            sense(&words[target].en)
        };
        if !seen.insert(prompt) {
            continue;
        }
        let mut choices = vec![target];
        all.shuffle(&mut rng);
        for &i in &all {
            if choices.iter().any(|&j| answer(i) == answer(j))
                || sense(&words[i].vi) == sense(&words[target].vi)
                || sense(&words[i].en) == sense(&words[target].en)
            {
                continue;
            }
            choices.push(i);
            if choices.len() == 4 {
                break;
            }
        }
        if choices.len() < 2 && mode != Mode::Spelling {
            continue;
        }
        choices.shuffle(&mut rng);
        let right = choices.iter().position(|&i| i == target).unwrap();
        result.push(Question {
            target,
            choices,
            right,
        });
        if mode != Mode::Speed && result.len() == 10 {
            break;
        }
    }
    result
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn offline() {
        let c = catalog();
        assert!(c.courses.len() >= 4);
        assert!(
            c.courses[..4]
                .iter()
                .all(|c| c.units.iter().any(|u| !u.words.is_empty()))
        );
        for course in &c.courses[..4] {
            assert!(!course.units.is_empty());
            for u in &course.units {
                for mode in [
                    Mode::English,
                    Mode::Meaning,
                    Mode::Listening,
                    Mode::Speed,
                    Mode::Spelling,
                ] {
                    let qs = questions(&u.words, mode, (0..u.words.len()).collect());
                    assert!(!qs.is_empty());
                    for q in qs {
                        assert_eq!(q.choices[q.right], q.target);
                        assert_eq!(
                            q.choices.iter().collect::<BTreeSet<_>>().len(),
                            q.choices.len()
                        );
                    }
                }
            }
        }
    }
    #[test]
    fn sync_keeps_other_device_changes() {
        let mut p = json!({"data":{"st9:known":"[\"remote\"]","st9:fav":"{\"a\":1}","st9:lab":"abc","st7:known":"[]"}});
        let mut local = Marks::default();
        local.toggle("local", false);
        let sent = local.clone();
        let result = sent.patch(&mut p, "st9:").unwrap();
        assert!(result.known.contains("remote") && result.known.contains("local"));
        assert_eq!(p["data"]["st9:lab"], "abc");
        assert_eq!(p["data"]["st9:fav"], "{\"a\":1}");
        local.toggle("local", false);
        local.ack(&sent);
        assert!(local.dirty());
        local.merge(&result);
        assert!(!local.known.contains("local"));
        assert_eq!(sense("  Đẹp   lắm!"), "%C4%91%E1%BA%B9p%20l%E1%BA%AFm!");
    }
    #[test]
    fn persists() {
        let tmp = tempfile::tempdir().unwrap();
        let p = tmp.path().join("state");
        let mut s = State::default();
        s.marks.entry("guest".into()).or_default().toggle("x", true);
        s.save(&p).unwrap();
        s.save(&p).unwrap();
        assert!(State::load(&p).unwrap().marks["guest"].fav.contains("x"))
    }
}

impl State {
    // Merge only guest cards. Browser backups may also contain classroom drafts and other personal fields.
    pub fn import_guest(&mut self, catalog: &Catalog, raw: &[u8]) -> Result<usize, String> {
        let root: Value = serde_json::from_slice(raw).map_err(|_| "Tệp sao lưu không hợp lệ")?;
        let data = match root["app"].as_str() {
            Some("VocHubPlus") => &root["data"],
            Some("vochub") => &root["d"],
            _ => return Err("Đây không phải tệp sao lưu VocaNomi.".into()),
        };
        let mut imported = Vec::new();
        for c in &catalog.courses {
            let marks = Marks::read(data, &c.prefix)?;
            if !marks.known.is_empty() || !marks.fav.is_empty() {
                imported.push((format!(":{}", c.prefix), marks))
            }
        }
        if imported.is_empty() {
            return Err("Không tìm thấy thẻ khách đã thuộc hoặc yêu thích trong tệp.".into());
        }
        let mut added = 0;
        for (key, marks) in imported {
            let old = self.marks.entry(key).or_default();
            let before = old.known.len() + old.fav.len();
            old.known.extend(marks.known);
            old.fav.extend(marks.fav);
            added += old.known.len() + old.fav.len() - before;
        }
        Ok(added)
    }
}
#[test]
fn guest_backup() {
    let c = catalog();
    let mut s = State::default();
    let backup=json!({"app":"VocHubPlus","data":{"st9:known":"[\"example\"]","st9:acc:account:known":"[\"private\"]","st6:fav":"{\"x\":1}"}}).to_string();
    assert_eq!(s.import_guest(&c, backup.as_bytes()), Ok(2));
    assert_eq!(s.import_guest(&c, backup.as_bytes()), Ok(0));
    assert!(!s.marks[":st9:"].known.contains("private"));
}
