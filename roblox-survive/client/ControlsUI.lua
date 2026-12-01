-- The controls window: rebind keys and controller buttons, and drag the phone buttons around.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local Controls = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Controls"))
local UI = require(script.Parent:WaitForChild("UI"))
local Binds = require(script.Parent:WaitForChild("Binds"))
local c = UI.c

local M = {}

-- ctx: root, movable, hudPlace, T, lang(), openModal, close(), kind(), editing(on), rebuild(fn)
function M.new(ctx)
	local root, movable, hudPlace, T = ctx.root, ctx.movable, ctx.hudPlace, ctx.T

	---------------------------------------------------------------- controls: keys, controller buttons, phone layout
	-- phones: drag the screen buttons anywhere; the places are saved with the profile
	local function editHud()
		ctx.close()
		ctx.editing(true)
		local layer = UI.frame({ Name = "HudEdit", Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.new(0, 0, 0), BackgroundTransparency = 0.6, ZIndex = 200, Active = true, Parent = root })
		local rootScale = root:FindFirstChildOfClass("UIScale")
		local handles, conns = {}, {}
		local drag = nil -- { id, input, start, x, y }
		local function follow()
			for id, h in pairs(handles) do
				local obj = movable[id].obj
				h.Size, h.AnchorPoint, h.Position = obj.Size, obj.AnchorPoint, obj.Position
			end
		end
		for id, m in pairs(movable) do
			local h = UI.new("TextButton", { Text = "", AutoButtonColor = false, BackgroundColor3 = c.gold, BackgroundTransparency = 0.7, ZIndex = 202, Parent = layer })
			UI.corner(h, 10)
			UI.stroke(h, c.gold, 3)
			handles[id] = h
			h.InputBegan:Connect(function(input)
				if drag then return end
				if input.UserInputType == Enum.UserInputType.Touch or input.UserInputType == Enum.UserInputType.MouseButton1 then
					local x, y = Binds.hud(id)
					drag = { id = id, input = input, start = Vector2.new(input.Position.X, input.Position.Y), x = x, y = y }
				end
			end)
		end
		follow()
		table.insert(conns, UserInputService.InputChanged:Connect(function(input)
			if not drag then return end
			if input ~= drag.input and not (input.UserInputType == Enum.UserInputType.MouseMovement and drag.input.UserInputType == Enum.UserInputType.MouseButton1) then return end
			local d = (Vector2.new(input.Position.X, input.Position.Y) - drag.start) / (rootScale and rootScale.Scale or 1)
			Binds.setHud(drag.id, drag.x + d.X, drag.y + d.Y)
			hudPlace(drag.id)
			-- never off the screen
			local obj = movable[drag.id].obj
			local p, size, screen = obj.AbsolutePosition, obj.AbsoluteSize, layer.AbsoluteSize
			local origin = layer.AbsolutePosition
			local dx = math.max(origin.X - p.X, 0) + math.min(origin.X + screen.X - (p.X + size.X), 0)
			local dy = math.max(origin.Y - p.Y, 0) + math.min(origin.Y + screen.Y - (p.Y + size.Y), 0)
			-- the minimap is bigger than the others: only pull back what sticks out
			if drag.id ~= "hotbar" or size.X <= screen.X then
				local s = rootScale and rootScale.Scale or 1
				local x, y = Binds.hud(drag.id)
				if dx ~= 0 or dy ~= 0 then Binds.setHud(drag.id, x + dx / s, y + dy / s) hudPlace(drag.id) end
			end
			follow()
		end))
		table.insert(conns, UserInputService.InputEnded:Connect(function(input)
			if drag and (input == drag.input or input.UserInputType == Enum.UserInputType.MouseButton1) then drag = nil end
		end))
		UI.text({ Text = T("layoutHint"), Size = UDim2.new(1, 0, 0, 30), Position = UDim2.new(0, 0, 0.36, 0), TextSize = 22, TextStrokeTransparency = 0.4, ZIndex = 203, Parent = layer })
		local function finish()
			for _, cn in ipairs(conns) do cn:Disconnect() end
			layer:Destroy()
			ctx.editing(false)
			Binds.saveHud()
		end
		UI.button({ Text = T("layoutDone"), Size = UDim2.fromOffset(170, 52), AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(0.5, -8, 0.44, 0), TextColor3 = c.bg, ZIndex = 203, Parent = layer }, finish)
		UI.button({ Text = T("resetControls"), Size = UDim2.fromOffset(170, 52), Position = UDim2.new(0.5, 8, 0.44, 0), BackgroundColor3 = c.card2, TextColor3 = c.text, TextSize = 18, ZIndex = 203, Parent = layer }, function()
			Binds.resetHud()
			follow()
		end)
	end

	local controlsTab = nil
	local capture = nil -- the connection waiting for the new key
	local function stopCapture()
		if capture then capture:Disconnect() capture = nil end
		-- a moment later, so the key just chosen doesn't also do its action
		task.defer(function() if not capture then Binds.capturing = false end end)
	end
	local function controlsModal()
		stopCapture()
		if not controlsTab then
			local t = UserInputService:GetLastInputType()
			controlsTab = t == Enum.UserInputType.Touch and "phone" or (UI.usingGamepad() and "pad" or "kb")
		end
		local content = ctx.openModal("controls", T("controls"), UDim2.fromOffset(560, 600))
		local tabs = UI.frame({ Size = UDim2.new(1, 0, 0, 44), BackgroundTransparency = 1, ZIndex = 53, Parent = content })
		UI.list(tabs, 8, Enum.FillDirection.Horizontal)
		for i, tab in ipairs({ { "kb", "tabPC" }, { "pad", "tabPad" }, { "phone", "tabPhone" } }) do
			local on = controlsTab == tab[1]
			UI.button({ Text = T(tab[2]), Size = UDim2.new(1 / 3, -6, 1, 0), LayoutOrder = i, BackgroundColor3 = on and c.accent or c.card, TextColor3 = on and c.bg or c.text, TextSize = 19, ZIndex = 54, Parent = tabs }, function()
				controlsTab = tab[1]
				controlsModal()
			end)
		end
		if controlsTab == "phone" then
			UI.text({ Text = T("layoutHint"), Size = UDim2.new(1, 0, 0, 50), Position = UDim2.fromOffset(0, 90), TextWrapped = true, TextSize = 18, TextColor3 = c.dim, ZIndex = 54, Parent = content })
			UI.button({ Text = T("editLayout"), Size = UDim2.new(1, -40, 0, 60), Position = UDim2.fromOffset(20, 160), TextColor3 = c.bg, ZIndex = 54, Parent = content }, editHud)
			UI.button({ Text = T("resetControls"), Size = UDim2.new(1, -40, 0, 50), Position = UDim2.fromOffset(20, 234), BackgroundColor3 = c.card2, TextColor3 = c.text, TextSize = 19, ZIndex = 54, Parent = content }, function()
				Binds.resetHud()
				UI.toast(root, T("layoutDone"))
			end)
			return
		end
		local dev = controlsTab
		if dev == "pad" then
			UI.text({ Text = T("padHint"), Size = UDim2.new(1, 0, 0, 20), Position = UDim2.fromOffset(0, 48), TextSize = 13, TextColor3 = c.dim, ZIndex = 54, Parent = content })
		end
		local scroll = UI.scroll({ Size = UDim2.new(1, 0, 1, -130), Position = UDim2.fromOffset(0, 72), ZIndex = 53, Parent = content })
		UI.list(scroll, 6)
		local ar = ctx.lang() == "ar"
		for i, a in ipairs(Controls.ACTIONS) do
			local row = UI.frame({ Size = UDim2.new(1, -8, 0, 44), BackgroundColor3 = c.card, LayoutOrder = i, ZIndex = 54, Parent = scroll })
			UI.corner(row, 10)
			UI.text({ Text = T("bn_" .. a.id), Size = UDim2.new(0.6, -16, 1, 0), Position = UDim2.new(ar and 0.4 or 0, ar and 4 or 12, 0, 0), TextXAlignment = UI.align(ctx.lang()), TextSize = 18, ZIndex = 55, Parent = row })
			local key
			key = UI.button({ Text = Binds.label(Binds.get(a.id, dev)), Size = UDim2.new(0.36, 0, 0, 36), AnchorPoint = Vector2.new(ar and 0 or 1, 0.5), Position = UDim2.new(ar and 0 or 1, ar and 8 or -8, 0.5, 0), BackgroundColor3 = c.card2, TextColor3 = c.gold, TextSize = 17, ZIndex = 55, Parent = row }, function()
				stopCapture()
				Binds.capturing = true
				key.Text = T("pressKey")
				capture = UserInputService.InputBegan:Connect(function(input)
					local name, from = Binds.nameOf(input)
					if input.KeyCode == Enum.KeyCode.Escape or input.KeyCode == Enum.KeyCode.ButtonB then
						stopCapture()
						if key.Parent then key.Text = Binds.label(Binds.get(a.id, dev)) end
						return
					end
					if from ~= dev or name == "Unknown" then return end
					-- jump, Roblox's own buttons and the sticks stay as they are
					if name == "ButtonA" or name == "ButtonStart" or name == "ButtonSelect" or name == "Space" or string.find(name, "Thumbstick") or name == "Slash" then return end
					stopCapture()
					Binds.set(a.id, dev, name)
					if ctx.kind() == "controls" then
						ctx.rebuild(controlsModal)
					end
				end)
			end)
		end
		UI.button({ Text = T("resetControls"), Size = UDim2.new(1, 0, 0, 46), Position = UDim2.new(0, 0, 1, -46), BackgroundColor3 = c.card2, TextColor3 = c.text, TextSize = 18, ZIndex = 54, Parent = content }, function()
			Binds.reset(dev)
			ctx.rebuild(controlsModal)
		end)
		-- closing the window stops waiting for a key
		content.Destroying:Connect(function() if ctx.kind() ~= "controls" then stopCapture() end end)
	end

	return {
		open = function()
			controlsTab = nil
			controlsModal()
		end,
		edit = editHud,
	}
end

return M
