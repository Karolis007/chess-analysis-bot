//! Runs the bundled Stockfish. Its processes share one copy of the neural network,
//! so extra engines cost little memory.
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::os::windows::process::CommandExt;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use tauri::{ipc::Channel, State};

const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Default)]
pub struct Engines(Mutex<HashMap<u32, Child>>);

impl Engines {
    pub fn stop_all(&self) {
        self.0.lock().unwrap().drain().for_each(|(_, child)| end(child));
    }
}

fn end(mut child: Child) {
    let _ = child.kill();
    let _ = child.wait();
}

/// Sends each line the engine prints to the page, then `None` once the engine exits.
#[tauri::command(async)]
pub fn engine_start(
    engines: State<Engines>,
    id: u32,
    lines: Channel<Option<String>>,
) -> Result<(), String> {
    let app = std::env::current_exe().map_err(|e| e.to_string())?;
    let mut child = Command::new(app.with_file_name("stockfish.exe"))
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map_err(|e| e.to_string())?;
    let output = child.stdout.take().expect("stdout is piped");
    std::thread::spawn(move || {
        for line in BufReader::new(output).lines().map_while(Result::ok) {
            if lines.send(Some(line)).is_err() {
                return;
            }
        }
        let _ = lines.send(None);
    });
    engines.0.lock().unwrap().insert(id, child);
    Ok(())
}

#[tauri::command(async)]
pub fn engine_send(engines: State<Engines>, id: u32, command: String) -> Result<(), String> {
    let mut engines = engines.0.lock().unwrap();
    let child = engines.get_mut(&id).ok_or("The engine is not running")?;
    let input = child.stdin.as_mut().expect("stdin is piped");
    writeln!(input, "{command}").map_err(|e| e.to_string())
}

#[tauri::command(async)]
pub fn engine_stop(engines: State<Engines>, id: u32) {
    let child = engines.0.lock().unwrap().remove(&id);
    if let Some(child) = child {
        end(child);
    }
}
